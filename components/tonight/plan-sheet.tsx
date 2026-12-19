"use client"

import { useState } from "react"
import { PlanRequestError, plansApi } from "@/lib/api/plans"
import type { FoundPlace } from "@/lib/tonight/geocode"
import { pushEnvironment } from "@/lib/tonight/push"
import { askPushPermission, registerPlanPush } from "@/lib/tonight/plan-push"
import { planPlaceBody, type Plan, type PlanOrigin } from "@/lib/tonight/plans"
import { roundCoordinate } from "@/lib/tonight/settings"
import { windowText } from "@/lib/tonight/time"
import type { NightPlace } from "@/lib/tonight/types"
import { useAreaName } from "@/lib/tonight/use-area-name"
import { useGeoPosition } from "@/lib/tonight/use-geo-position"
import { PlaceSearch } from "./place-search"
import { Rating } from "./rating"
import { Sheet } from "./sheet"

export interface PlanTarget {
  place: NightPlace
  /** 계획할 밤(yyyy-MM-dd) */
  date: string
  /** "오늘 밤", "금요일 밤" */
  nightLabel: string
  /** `place`가 그 밤의 평가를 담고 있는지. 예보가 없는 밤이면 등급을 적지 않는다 */
  evaluated: boolean
}

interface PlanSheetProps {
  target: PlanTarget
  onCreated: (plan: Plan) => void
  /** 그 밤의 계획이 이미 있다고 서버가 막았을 때 그 계획을 연다 */
  onOpenExisting: () => void
  onClose: () => void
}

type OriginChoice = "here" | "place" | "none"
type Failure = "exists" | "date" | "other"

const FAILURE_TEXT: Record<Failure, string> = {
  exists: "이날 밤에는 이미 세운 계획이 있어요.",
  date: "이날 밤은 계획할 수 없어요. 앞으로 7일 안의 밤을 골라 주세요.",
  other: "계획을 세우지 못했어요. 잠시 뒤에 다시 시도해 주세요.",
}

/**
 * 고른 곳과 밤으로 계획을 세우는 시트. 출발 위치는 지금 있는 곳이 기본이고, 검색으로 바꾸거나 정하지 않을 수 있다.
 * 출발 위치로 떠날 시각과 걸리는 시간을 어림한다. 알림 권한을 아직 정하지 않았으면 세울 때 한 번 묻고, 거절해도 계획은 세운다.
 */
export function PlanSheet({ target, onCreated, onOpenExisting, onClose }: PlanSheetProps) {
  const [choice, setChoice] = useState<OriginChoice>("here")
  const [picked, setPicked] = useState<{ name: string; lat: number; lon: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)
  const geo = useGeoPosition(choice === "here")
  // 서버로 보내는 출발 위치는 추천 요청처럼 1km로 줄인다
  const here = geo.position ? { lat: roundCoordinate(geo.position.lat), lon: roundCoordinate(geo.position.lon) } : null
  const hereArea = useAreaName(here)
  const askPush =
    pushEnvironment() === "ready" && typeof Notification !== "undefined" && Notification.permission === "default"

  const origin: PlanOrigin | null =
    choice === "here" && here
      ? { latitude: here.lat, longitude: here.lon, ...(hereArea ? { name: `${hereArea} 근처` } : {}) }
      : choice === "place" && picked
        ? { latitude: roundCoordinate(picked.lat), longitude: roundCoordinate(picked.lon), name: picked.name }
        : null
  const hereText =
    geo.status === "granted"
      ? hereArea
        ? `${hereArea} 근처에서 출발해요.`
        : "지금 있는 곳에서 출발해요."
      : geo.status === "denied"
        ? "위치 권한이 꺼져 있어요. 직접 정하거나 정하지 않고 세워도 돼요."
        : geo.status === "unavailable"
          ? "지금은 위치를 알 수 없어요. 직접 정하거나 정하지 않고 세워도 돼요."
          : "위치를 확인하는 중이에요."

  const submit = async () => {
    if (busy) return
    // 권한 창은 누른 바로 그때 띄워야 브라우저가 막지 않는다. 답을 기다리는 동안 계획을 세운다
    const permission = askPush ? askPushPermission() : null
    setBusy(true)
    setFailure(null)
    try {
      const plan = await plansApi.create({ date: target.date, place: planPlaceBody(target.place), ...(origin ? { origin } : {}) })
      if ((await permission) === "granted" || (!askPush && typeof Notification !== "undefined" && Notification.permission === "granted")) {
        // 알림을 받을 기기로 등록한다. 되지 않아도 계획은 세웠다
        await registerPlanPush().catch(() => false)
      }
      onCreated(plan)
    } catch (error) {
      const status = error instanceof PlanRequestError ? error.status : 0
      setFailure(status === 409 ? "exists" : status === 400 ? "date" : "other")
    } finally {
      setBusy(false)
    }
  }

  const place = target.place
  return (
    <Sheet title="이날 밤에 가기" onClose={onClose}>
      <div className="plan-what">
        <b>{place.name}</b>
        <span>
          {target.nightLabel}
          {target.evaluated ? <Rating level={place.level} compact /> : null}
          {target.evaluated && place.bestWindow ? <small>{windowText(place.bestWindow)}</small> : null}
        </span>
      </div>
      <div className="q">
        <div className="ql" id="plan-origin">
          어디서 출발하나요?
        </div>
        <div className="hint">떠날 시각과 걸리는 시간을 어림해 알려 드려요.</div>
        <div className="seg" role="group" aria-labelledby="plan-origin">
          <button type="button" aria-pressed={choice === "here"} onClick={() => setChoice("here")}>
            지금 있는 곳
          </button>
          <button type="button" aria-pressed={choice === "place"} onClick={() => setChoice("place")}>
            직접 정하기
          </button>
          <button type="button" aria-pressed={choice === "none"} onClick={() => setChoice("none")}>
            정하지 않음
          </button>
        </div>
        {choice === "here" ? <p className="plan-origin-note">{hereText}</p> : null}
        {choice === "place" ? (
          <div className="origin-pick">
            {picked ? <p className="plan-origin-note">{picked.name}에서 출발해요.</p> : null}
            <PlaceSearch
              label="출발 위치 검색"
              placeholder="동네, 도시, 역 이름으로 찾기"
              emptyHint="다른 이름으로 찾아보세요."
              onSelect={(found: FoundPlace) => setPicked({ name: found.name.slice(0, 40), lat: found.lat, lon: found.lon })}
            />
          </div>
        ) : null}
      </div>
      {failure ? (
        <div className="plan-failure" role="alert">
          <p className="field-error">{FAILURE_TEXT[failure]}</p>
          {failure === "exists" ? (
            <button type="button" className="btn" onClick={onOpenExisting}>
              계획 보기
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="actions">
        {askPush ? <p className="sheet-note plan-push-note">예보가 바뀌면 알림으로 알려 드려요.</p> : null}
        <button type="button" className="btn primary plan-submit" disabled={busy || (choice === "place" && !picked)} aria-busy={busy} onClick={() => void submit()}>
          {busy ? "계획을 세우는 중" : "계획 세우기"}
        </button>
      </div>
    </Sheet>
  )
}
