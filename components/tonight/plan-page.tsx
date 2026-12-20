"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useState } from "react"
import { useAuthInit } from "@/components/auth/AuthProvider"
import { useToast } from "@/hooks/use-toast"
import { PlanRequestError, plansApi, type PlanChange } from "@/lib/api/plans"
import { authStore } from "@/lib/store/authStore"
import { useHistoryLayers } from "@/lib/tonight/history-layers"
import { koreanTime } from "@/lib/tonight/moon"
import { directionsUrl, travelText } from "@/lib/tonight/place"
import { feedbackQuestion, feedbackReasonLabels, feedbackSummary } from "@/lib/tonight/plan-feedback"
import {
  afterArrival,
  departIso,
  estimateTravelMinutes,
  gotWorse,
  kstIso,
  offersAlternatives,
  planNightPlace,
  planFailureText,
  planPlaceBody,
  plusMinutes,
  timelineTime,
  tonightOf,
  type PlanDetail,
} from "@/lib/tonight/plans"
import { settingsOf, useSettings } from "@/lib/tonight/settings-store"
import { koreanClock, nightName, windowText } from "@/lib/tonight/time"
import type { NightPlace } from "@/lib/tonight/types"
import { useGeoPosition } from "@/lib/tonight/use-geo-position"
import { monthDayText } from "@/lib/tonight/week"
import { HeroCard } from "./hero-card"
import { ChevronIcon, ExternalIcon } from "./icons"
import { LoginSheet } from "./login-sheet"
import { PlanFeedbackForm } from "./plan-feedback-form"
import { Rating } from "./rating"
import { Sheet } from "./sheet"
import "./tonight.css"
import "./plan.css"

type State =
  | { status: "loading" }
  | { status: "ready"; plan: PlanDetail }
  | { status: "failed" }
  /** 없는 계획이거나 남의 계획(404, 403) */
  | { status: "missing" }
  | { status: "login" }

/** 소셜 로그인에서 돌아올 주소. 콜백 페이지(app/oauth/callback)가 읽고 지운다 */
export const RETURN_TO_KEY = "bb.returnTo"

/** "그대로 두기"를 고른 계획과 그때의 등급. 등급이 바뀌기 전까지는 다른 밤과 곳을 접어 둔다 */
const KEEP_KEY = (id: number) => `bb.planKeep.${id}`

/**
 * 계획 화면(`/plans/{id}`). 알림을 누르면 여기로 온다. 그 밤의 지금 평가(장소 카드), 떠날 시각과 걸리는 시간,
 * 그날 밤이면 도착한 뒤에 일어나는 일, 예보가 나빠졌거나 가장 좋은 등급이 아니면 다른 밤과 다른 곳을 보여 준다.
 * 지난 계획이면 다녀왔는지 묻는다.
 */
export function PlanPage({ id }: { id: number }) {
  const router = useRouter()
  const { toast } = useToast()
  const { isInitializing } = useAuthInit()
  const isAuthenticated = authStore((state) => state.isAuthenticated)
  const settingsState = useSettings()
  const settings = settingsOf(settingsState)
  const [state, setState] = useState<State>({ status: "loading" })
  const [sheet, setSheet] = useState<"login" | "cancel" | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [kept, setKept] = useState<string | null>(null)
  const [feedbackDone, setFeedbackDone] = useState<"sent" | "skipped" | null>(null)
  /** 지난 계획의 다녀온 밤을 물을지. 건너뛰었거나 7일이 지났으면 묻지 않는다 */
  const [askFeedback, setAskFeedback] = useState(true)
  const layers = useHistoryLayers((layer) => {
    if (layer === "sheet") setSheet(null)
  })
  const openSheet = (next: "login" | "cancel") => {
    setSheet(next)
    layers.open("sheet")
  }
  const closeSheet = () => {
    setSheet(null)
    layers.close("sheet")
  }

  useEffect(() => {
    void useSettings.persist.rehydrate()
  }, [])
  useEffect(() => {
    document.documentElement.dataset.red = settings.redScreen ? "1" : "0"
  }, [settings.redScreen])

  const load = useCallback(async () => {
    setState((current) => (current.status === "ready" ? current : { status: "loading" }))
    try {
      const plan = await plansApi.get(id)
      // 지난 계획을 건너뛰었는지는 계획에 없다. 목록의 feedbackDue에 들어 있을 때만 묻는다(목록을 받지 못하면 묻는다)
      if (plan.status === "PAST" && !plan.feedback) {
        const due = await plansApi
          .list()
          .then((list) => list.feedbackDue.some((item) => item.id === plan.id))
          .catch(() => true)
        setAskFeedback(due)
      }
      setState({ status: "ready", plan })
      try {
        setKept(window.localStorage.getItem(KEEP_KEY(id)))
      } catch {
        setKept(null)
      }
    } catch (error) {
      const status = error instanceof PlanRequestError ? error.status : 0
      setState(status === 404 || status === 403 ? { status: "missing" } : status === 401 ? { status: "login" } : { status: "failed" })
    }
  }, [id])

  useEffect(() => {
    if (isInitializing) return
    if (!isAuthenticated) {
      setState({ status: "login" })
      return
    }
    void load()
  }, [isInitializing, isAuthenticated, load])

  const change = async (label: string, body: PlanChange, done: string) => {
    if (busy) return
    setBusy(label)
    try {
      await plansApi.change(id, body)
      toast({ title: done })
      await load()
    } catch (error) {
      const status = error instanceof PlanRequestError ? error.status : 0
      toast({
        title: status === 409 ? "그날 밤에는 이미 세운 계획이 있어요" : "계획을 바꾸지 못했어요",
        description:
          status === 409
            ? undefined
            : status === 400 || status === 404
              ? planFailureText(status, error instanceof PlanRequestError ? error.message : "")
              : "잠시 뒤에 다시 시도해 주세요.",
        variant: "destructive",
      })
      // 취소된 계획(404)이면 화면도 그 상태로 바꾼다
      if (status === 404) await load()
    } finally {
      setBusy(null)
    }
  }

  const cancel = async () => {
    setBusy("cancel")
    try {
      // 다른 기기에서 이미 취소했으면(404) 취소한 것으로 본다
      await plansApi.remove(id).catch((error: unknown) => {
        if (!(error instanceof PlanRequestError && error.status === 404)) throw error
      })
      toast({ title: "계획을 취소했어요" })
      // 확인 창이 쌓은 기록 칸을 되돌린 뒤에 첫 화면으로 바꾼다. 먼저 바꾸면 되돌리기가 계획 화면을 다시 연다.
      // 지운 계획 화면은 기록에 남기지 않는다
      window.addEventListener("popstate", () => router.replace("/"), { once: true })
      closeSheet()
    } catch {
      toast({ title: "계획을 취소하지 못했어요", description: "잠시 뒤에 다시 시도해 주세요.", variant: "destructive" })
    } finally {
      setBusy(null)
    }
  }

  const keep = (plan: PlanDetail) => {
    const value = plan.night?.level ?? "NONE"
    setKept(value)
    try {
      window.localStorage.setItem(KEEP_KEY(plan.id), value)
    } catch {
      // 저장하지 못하면 다음에 열 때 다시 보여 준다
    }
  }

  const now = Date.now()
  const tonight = tonightOf(now)
  let body
  if (state.status === "loading") {
    body = (
      <div className="plan-skeleton" aria-busy="true" aria-label="계획을 불러오는 중">
        <i />
        <i />
        <i />
      </div>
    )
  } else if (state.status === "failed") {
    body = (
      <div className="plan-state" role="alert">
        <b>계획을 불러오지 못했어요</b>
        <p className="calm">연결을 확인하고 다시 불러와 주세요.</p>
        <div className="actions">
          <button type="button" className="btn primary" onClick={() => void load()}>
            다시 불러오기
          </button>
        </div>
      </div>
    )
  } else if (state.status === "missing") {
    body = (
      <div className="plan-state">
        <b>계획을 찾지 못했어요</b>
        <p className="calm">취소했거나 다른 계정의 계획이에요.</p>
        <div className="actions">
          <Link className="btn" href="/">
            오늘 밤 추천 보기
          </Link>
        </div>
      </div>
    )
  } else if (state.status === "login") {
    body = (
      <div className="plan-state">
        <b>계획을 보려면 로그인이 필요해요</b>
        <div className="actions">
          <button type="button" className="btn primary" onClick={() => openSheet("login")}>
            로그인
          </button>
        </div>
      </div>
    )
  } else {
    body = (
      <PlanBody
        plan={state.plan}
        tonight={tonight}
        now={now}
        busy={busy}
        kept={kept}
        showScore={settings.showScore}
        feedbackDone={feedbackDone}
        askFeedback={askFeedback}
        onFeedbackDone={(result) => {
          setFeedbackDone(result)
          if (result === "sent") void load()
        }}
        onChange={change}
        onKeep={() => keep(state.plan)}
        onCancel={() => openSheet("cancel")}
      />
    )
  }

  return (
    <div className="bb plan-page">
      <header className="top">
        <Link href="/" className="plan-back" aria-label="첫 화면으로">
          <ChevronIcon />
        </Link>
        <Link href="/" className="brand home-link" aria-label="처음으로">
          <img src="/icons/wordmark.svg" alt="" width={86} height={30} />
        </Link>
      </header>
      <main className="plan-main">{body}</main>
      {sheet === "login" ? (
        <LoginSheet
          onClose={closeSheet}
          onDone={() => {
            closeSheet()
            toast({ title: "로그인했어요" })
          }}
          onLeave={() => {
            try {
              window.sessionStorage.setItem(RETURN_TO_KEY, window.location.pathname)
            } catch {
              // 저장하지 못하면 돌아와서 첫 화면부터 본다
            }
          }}
        />
      ) : null}
      {sheet === "cancel" ? (
        <Sheet title="계획을 취소할까요?" onClose={closeSheet}>
          <p className="calm">취소하면 이날 밤의 알림도 오지 않아요.</p>
          <div className="actions">
            <button type="button" className="btn" onClick={closeSheet}>
              닫기
            </button>
            <button type="button" className="btn danger" disabled={busy === "cancel"} aria-busy={busy === "cancel"} onClick={() => void cancel()}>
              {busy === "cancel" ? "취소하는 중" : "계획 취소"}
            </button>
          </div>
        </Sheet>
      ) : null}
    </div>
  )
}

interface PlanBodyProps {
  plan: PlanDetail
  tonight: string
  now: number
  busy: string | null
  kept: string | null
  showScore: boolean
  feedbackDone: "sent" | "skipped" | null
  askFeedback: boolean
  onFeedbackDone: (result: "sent" | "skipped") => void
  onChange: (label: string, body: PlanChange, done: string) => Promise<void>
  onKeep: () => void
  onCancel: () => void
}

function PlanBody({ plan, tonight, now, busy, kept, showScore, feedbackDone, askFeedback, onFeedbackDone, onChange, onKeep, onCancel }: PlanBodyProps) {
  const place = planNightPlace(plan)
  const past = plan.status === "PAST"
  const name = past ? `${monthDayText(plan.date)} 밤` : nightName(plan.date, tonight)
  const isTonight = !past && plan.date === tonight
  const alternatives =
    !past && offersAlternatives(plan) && kept !== (plan.night?.level ?? "NONE") ? plan.alternatives : null
  const destination = { name: plan.place.name, latitude: plan.place.latitude, longitude: plan.place.longitude }

  return (
    <div className="plan-view">
      <p className="plan-eyebrow">
        {name} 계획 · {monthDayText(plan.date)}
      </p>
      {past ? (
        feedbackDone ? (
          <p className="calm plan-fb-done">{feedbackDone === "sent" ? "의견을 남겼어요. 고마워요." : "이 계획은 다시 묻지 않을게요."}</p>
        ) : plan.feedback ? (
          <div className="plan-fb-given">
            <b>남긴 의견</b>
            <p className="calm">{feedbackSummary(plan.feedback)}</p>
            {feedbackReasonLabels(plan.feedback).length > 0 ? <p className="calm small">{feedbackReasonLabels(plan.feedback).join(", ")}</p> : null}
            {plan.feedback.comment ? <p className="calm small">{plan.feedback.comment}</p> : null}
          </div>
        ) : !askFeedback ? (
          <p className="calm plan-fb-done">지난 밤의 계획이에요.</p>
        ) : (
          <section className="fb-card" aria-label="다녀온 밤">
            <PlanFeedbackForm planId={plan.id} question={feedbackQuestion(plan, tonight)} onDone={onFeedbackDone} />
          </section>
        )
      ) : null}
      {plan.closed ? (
        <p className="plan-warn" role="status">
          이날 밤에는 겨울 통제로 가는 길이 막혀요. 다른 밤이나 다른 곳을 골라 주세요.
        </p>
      ) : null}
      {alternatives ? (
        <Alternatives plan={plan} tonight={tonight} busy={busy} onChange={onChange} onKeep={onKeep} />
      ) : null}
      {place && !plan.closed ? (
        <HeroCard key={`${plan.id}/${plan.date}/${plan.place.latitude}`} place={place} eyebrow={name} nightLabel={name} showScore={showScore} />
      ) : !plan.closed && !past ? (
        <p className="calm">이날 밤은 아직 예보가 없어요.</p>
      ) : null}
      {!past ? <Departure plan={plan} /> : null}
      {!place || plan.closed ? (
        <a className="btn plan-directions" href={directionsUrl(destination)} target="_blank" rel="noopener noreferrer">
          길찾기
          <ExternalIcon />
        </a>
      ) : null}
      {isTonight && place && !plan.closed ? <GoingTonight plan={plan} place={place} now={now} /> : null}
      {!past ? (
        <div className="plan-foot">
          <button type="button" className="btn danger" onClick={onCancel}>
            계획 취소
          </button>
        </div>
      ) : null}
    </div>
  )
}

/** 떠날 시각과 걸리는 시간. 출발 위치로 서버가 어림한 값이다 */
function Departure({ plan }: { plan: PlanDetail }) {
  if (plan.travelMinutes === undefined) {
    return (
      <section className="plan-depart">
        <h2>떠날 시각</h2>
        <p className="calm small">출발 위치를 정하지 않아서 떠날 시각은 어림하지 않았어요.</p>
      </section>
    )
  }
  const travel =
    plan.travelMinutes < 5
      ? "출발 위치 바로 근처예요."
      : `${plan.origin?.name ? `${plan.origin.name}에서 ` : ""}${travelText({ minutes: plan.travelMinutes, distanceKm: 0 })} 걸려요.`
  return (
    <section className="plan-depart">
      <h2>떠날 시각</h2>
      {plan.departAt ? <p className="plan-depart-time">{koreanClock(plan.departAt)}쯤 떠나요</p> : null}
      <p className="calm small">{travel} 직선거리로 어림한 시간이라 실제와 다를 수 있어요.</p>
    </section>
  )
}

/**
 * 그날 밤의 계획. 열 때 한 번 위치를 묻고(따라다니지 않는다), 지금 떠나면 언제쯤 닿는지와 그 뒤에 일어나는 일을 시각 순서로 보여 준다.
 * 위치를 모르면 계획한 출발 시각으로 어림하고, 그것도 없으면 밤의 처음부터 적는다.
 */
function GoingTonight({ plan, place, now }: { plan: PlanDetail; place: NightPlace; now: number }) {
  const geo = useGeoPosition(true)
  const here = geo.position
  let arrival: string | null = null
  let line: string
  if (here) {
    const minutes = estimateTravelMinutes(here, { lat: place.latitude, lon: place.longitude })
    arrival = kstIso(now + minutes * 60_000)
    line =
      minutes < 5
        ? "지금 있는 곳 바로 근처예요."
        : `지금 떠나면 ${travelText({ minutes, distanceKm: 0 })} 걸려 ${koreanTime(arrival)}쯤 닿아요.`
  } else if (plan.departAt && plan.travelMinutes !== undefined) {
    arrival = plusMinutes(departIso(plan.date, plan.departAt), plan.travelMinutes)
    line = `${koreanClock(plan.departAt)}에 떠나면 ${koreanTime(arrival)}쯤 닿아요.`
  } else {
    line = geo.status === "asking" || geo.status === "locating" || geo.status === "checking" ? "지금 있는 곳을 확인하는 중이에요." : "이날 밤에 일어나는 일이에요."
  }
  const items = plan.night ? afterArrival(plan.night, arrival) : []
  return (
    <section className="plan-going" aria-labelledby="plan-going-title">
      <h2 id="plan-going-title">가는 날</h2>
      <p className="calm small">{line}</p>
      {items.length > 0 ? (
        <ol className="plan-timeline">
          {items.map((item, index) => (
            <li key={`${item.kind}-${item.time}-${index}`} data-kind={item.kind}>
              <time dateTime={item.time}>{timelineTime(item)}</time>
              <span>
                <b>{item.title}</b>
                {item.detail ? <small>{item.detail}</small> : null}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="calm small">도착한 뒤로는 날이 밝을 때까지 바뀌는 것이 없어요.</p>
      )}
    </section>
  )
}

/** 예보가 나빠졌거나 가장 좋은 등급이 아닐 때의 다른 밤과 다른 곳. 바꾸거나 그대로 둔다 */
function Alternatives({
  plan,
  tonight,
  busy,
  onChange,
  onKeep,
}: {
  plan: PlanDetail
  tonight: string
  busy: string | null
  onChange: PlanBodyProps["onChange"]
  onKeep: () => void
}) {
  const worse = gotWorse(plan)
  return (
    <section className="plan-alts" aria-labelledby="plan-alts-title">
      <h2 id="plan-alts-title">{worse ? "예보가 나빠졌어요" : plan.night ? "더 맑은 밤과 곳도 있어요" : "다른 밤과 곳"}</h2>
      {plan.alternatives.nights.length > 0 ? (
        <ul className="plan-alt-list" aria-label="같은 곳의 다른 밤">
          {plan.alternatives.nights.map((night) => (
            <li key={night.date}>
              <span>
                <b>{nightName(night.date, tonight)}</b>
                <small>{night.bestWindow ? `${windowText(night.bestWindow)}에 맑아요` : monthDayText(night.date)}</small>
              </span>
              <Rating level={night.level} compact />
              <button
                type="button"
                className="btn"
                disabled={busy !== null}
                aria-busy={busy === `night-${night.date}`}
                onClick={() => void onChange(`night-${night.date}`, { date: night.date }, "밤을 바꿨어요")}
              >
                밤 바꾸기
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {plan.alternatives.places.length > 0 ? (
        <ul className="plan-alt-list" aria-label="같은 밤의 다른 곳">
          {plan.alternatives.places.map((place) => (
            <li key={`${place.type}-${place.id}`}>
              <span>
                <b>{place.name}</b>
                <small>{place.bestWindow ? `${windowText(place.bestWindow)}에 맑아요` : travelText(place.travel)}</small>
              </span>
              <Rating level={place.level} compact />
              <button
                type="button"
                className="btn"
                disabled={busy !== null}
                aria-busy={busy === `place-${place.id}`}
                onClick={() => void onChange(`place-${place.id}`, { place: planPlaceBody(place) }, "장소를 바꿨어요")}
              >
                장소 바꾸기
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="actions">
        <button type="button" className="btn ghost" onClick={onKeep}>
          그대로 두기
        </button>
      </div>
    </section>
  )
}
