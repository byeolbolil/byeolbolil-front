"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { gearApi } from "@/lib/api/gear"
import { mediaApi } from "@/lib/api/media"
import { reportsApi } from "@/lib/api/reports"
import {
  MAX_MEDIA_PER_REPORT,
  TEXT_MAX,
  kindOf,
  matchingGear,
  suggestedGear,
  type GearSet,
} from "@/lib/tonight/media"
import { MediaProblem, preparePhoto, prepareVideo } from "@/lib/tonight/media-files"
import {
  CONDITIONS,
  OUTCOMES,
  defaultReportNight,
  myReportOn,
  pastNightName,
  reportableNights,
  type ReportCondition,
  type ReportOutcome,
  type SpotReports,
} from "@/lib/tonight/reports"
import { ReportMediaPicker, type PickedMedia } from "./report-media-picker"
import { Sheet } from "./sheet"

interface ReportSheetProps {
  spotId: number
  name: string
  /** 오늘 밤의 날짜 */
  tonight: string
  /** 후기 화면에서 내 후기를 고치려고 열었으면 그 후기의 밤 */
  initialNight?: string
  /** 남기거나 지웠을 때. 문구는 앱이 알린다. partial은 후기는 남겼지만 올리지 못한 파일이 있을 때다 */
  onDone: (kind: "saved" | "removed" | "partial", failedUploads?: number) => void
  onFailed: () => void
  onClose: () => void
}

/** 지금 한국 시간의 시. 브라우저의 시간대와 상관없이 한국 시간으로 본다 */
function seoulHour(): number {
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Seoul" }).format(new Date()))
}

let pickSeq = 0

/**
 * 다녀온 밤의 후기를 고르는 시트. 밤, 어땠는지, 현장 사정을 고르고, 원하면 사진과 영상을 세 개까지 붙인다.
 * 사진을 붙이면 장비와 글 칸이 열린다. 그 밤에 이미 남겼으면 고른 것과 붙은 사진이 그대로 보이고 지울 수 있다.
 */
export function ReportSheet({ spotId, name, tonight, initialNight, onDone, onFailed, onClose }: ReportSheetProps) {
  const nights = reportableNights(tonight)
  const [night, setNight] = useState(() =>
    initialNight && nights.includes(initialNight) ? initialNight : defaultReportNight(tonight, seoulHour()),
  )
  const [mine, setMine] = useState<SpotReports | null>(null)
  const [outcome, setOutcome] = useState<ReportOutcome | null>(null)
  const [conditions, setConditions] = useState<ReportCondition[]>([])
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const [picked, setPicked] = useState<PickedMedia[]>([])
  const [removed, setRemoved] = useState<number[]>([])
  const [gearSets, setGearSets] = useState<GearSet[]>([])
  const [gearId, setGearId] = useState<number | null>(null)
  const gearTouched = useRef(false)
  const [gearBusy, setGearBusy] = useState(false)

  // 내가 남긴 후기와 장비 묶음을 받아 둔다. 밤을 바꾸면 그 밤의 후기로 채운다
  useEffect(() => {
    const controller = new AbortController()
    reportsApi
      .list(spotId, controller.signal)
      .then(setMine)
      .catch(() => {
        // 받지 못하면 빈 채로 고른다. 남기면 서버가 고쳐 쓴다
      })
    return () => controller.abort()
  }, [spotId])
  useEffect(() => {
    gearApi
      .list()
      .then(setGearSets)
      .catch(() => {})
  }, [])
  const existing = myReportOn(mine, night)
  useEffect(() => {
    setOutcome(existing?.outcome ?? null)
    setConditions(existing?.conditions ?? [])
    setText(existing?.text ?? "")
    setRemoved([])
  }, [existing?.reportId, existing?.outcome, existing?.conditions, existing?.text])

  // 고른 파일의 작은 사진 주소는 시트를 닫을 때 놓아 준다
  const pickedRef = useRef(picked)
  pickedRef.current = picked
  useEffect(
    () => () => {
      for (const item of pickedRef.current) if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
    },
    [],
  )

  const attached = (existing?.media ?? []).filter((media) => !removed.includes(media.mediaId))
  const usable = picked.filter((item) => item.status !== "problem")
  const room = MAX_MEDIA_PER_REPORT - attached.length - usable.length
  const hasMedia = attached.length + usable.length > 0
  const firstShot = useMemo(() => picked.find((item) => item.status === "ready" && item.shot)?.shot ?? null, [picked])
  const suggestion = gearId === null ? suggestedGear(firstShot, gearSets) : null

  // 사진의 기종과 렌즈가 저장해 둔 묶음과 같으면 그 묶음을 골라 둔다. 직접 고른 뒤로는 건드리지 않는다
  useEffect(() => {
    if (gearTouched.current || gearId !== null) return
    const match = matchingGear(firstShot, gearSets)
    if (match) setGearId(match.gearSetId)
  }, [firstShot, gearSets, gearId])

  const update = (key: string, patch: Partial<PickedMedia>) =>
    setPicked((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)))

  const pick = (files: File[]) => {
    const accepted = files.slice(0, Math.max(0, room))
    const items: PickedMedia[] = accepted.map((file) => ({
      key: `p${++pickSeq}`,
      name: file.name,
      kind: kindOf(file) ?? "PHOTO",
      status: "preparing",
    }))
    setPicked((current) => [...current, ...items])
    items.forEach((item, index) => {
      const file = accepted[index]
      const kind = kindOf(file)
      if (!kind) {
        update(item.key, { status: "problem", problem: "사진이나 영상만 붙일 수 있어요." })
        return
      }
      const prepare = kind === "PHOTO" ? preparePhoto(file) : prepareVideo(file)
      prepare
        .then((prepared) =>
          update(item.key, {
            status: "ready",
            prepared,
            shot: prepared.shot,
            previewUrl: URL.createObjectURL(prepared.thumb),
          }),
        )
        .catch((error) =>
          update(item.key, {
            status: "problem",
            problem: error instanceof MediaProblem ? error.message : "이 파일을 열지 못했어요.",
          }),
        )
    })
  }
  const removePicked = (key: string) =>
    setPicked((current) => {
      const item = current.find((entry) => entry.key === key)
      if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl)
      return current.filter((entry) => entry.key !== key)
    })

  const createSuggested = async () => {
    if (!suggestion || gearBusy) return
    setGearBusy(true)
    try {
      const created = await gearApi.create(suggestion)
      setGearSets((current) => [...current, created])
      gearTouched.current = true
      setGearId(created.gearSetId)
    } catch {
      // 만들지 못하면 고르지 않은 채로 둔다
    } finally {
      setGearBusy(false)
    }
  }

  const toggle = (condition: ReportCondition) =>
    setConditions((current) =>
      current.includes(condition) ? current.filter((item) => item !== condition) : [...current, condition],
    )

  const preparing = picked.some((item) => item.status === "preparing")
  const save = async () => {
    if (!outcome || busy || preparing) return
    setBusy(true)
    try {
      const body = text.trim() && hasMedia ? { outcome, conditions, text: text.trim() } : { outcome, conditions }
      await reportsApi.save(spotId, night, body)
    } catch {
      setBusy(false)
      onFailed()
      return
    }
    let failed = 0
    for (const mediaId of removed) {
      await mediaApi.remove(mediaId).catch(() => {
        failed += 1
      })
    }
    for (const item of picked) {
      if (item.status !== "ready" || !item.prepared) continue
      try {
        await mediaApi.attach(spotId, night, item.prepared, item.kind === "PHOTO" ? gearId : null)
      } catch {
        failed += 1
      }
    }
    onDone(failed > 0 ? "partial" : "saved", failed)
  }
  const remove = async () => {
    if (busy) return
    setBusy(true)
    try {
      await reportsApi.remove(spotId, night)
      onDone("removed")
    } catch {
      setBusy(false)
      onFailed()
    }
  }

  return (
    <Sheet title={`${name} 다녀온 밤`} onClose={onClose}>
      <div className="q">
        <div className="ql">언제 다녀왔나요?</div>
        <div className="seg" role="group" aria-label="언제 다녀왔나요?">
          {nights.map((date) => (
            <button
              key={date}
              type="button"
              aria-pressed={night === date}
              data-reported={myReportOn(mine, date) ? "true" : undefined}
              onClick={() => setNight(date)}
            >
              {pastNightName(date, tonight)}
            </button>
          ))}
        </div>
      </div>
      <div className="q">
        <div className="ql">별이 보였나요?</div>
        <div className="seg" role="group" aria-label="별이 보였나요?">
          {OUTCOMES.map((item) => (
            <button key={item.value} type="button" aria-pressed={outcome === item.value} onClick={() => setOutcome(item.value)}>
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <div className="q">
        <div className="ql">현장은 어땠나요?</div>
        <div className="chips" role="group" aria-label="현장은 어땠나요?">
          {CONDITIONS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={conditions.includes(item.value)}
              onClick={() => toggle(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <ReportMediaPicker
        attached={attached}
        picked={picked}
        room={room}
        disabled={busy}
        onPick={pick}
        onRemoveAttached={(mediaId) => setRemoved((current) => [...current, mediaId])}
        onRemovePicked={removePicked}
      />
      {usable.some((item) => item.kind === "PHOTO") ? (
        <div className="q">
          <label className="ql" htmlFor="report-gear">
            장비
          </label>
          <select
            id="report-gear"
            className="text-input"
            value={gearId ?? ""}
            disabled={busy}
            onChange={(event) => {
              gearTouched.current = true
              setGearId(event.target.value ? Number(event.target.value) : null)
            }}
          >
            <option value="">고르지 않음</option>
            {gearSets.map((set) => (
              <option key={set.gearSetId} value={set.gearSetId}>
                {set.name}
              </option>
            ))}
          </select>
          {suggestion ? (
            <button type="button" className="btn ghost gear-suggest" disabled={gearBusy || busy} onClick={() => void createSuggested()}>
              {`'${suggestion.name}' 묶음으로 저장하기`}
            </button>
          ) : null}
        </div>
      ) : null}
      {hasMedia ? (
        <div className="q">
          <label className="ql" htmlFor="report-text">
            사진에 대해 적기
          </label>
          <textarea
            id="report-text"
            className="text-input report-text-input"
            rows={4}
            maxLength={TEXT_MAX}
            value={text}
            disabled={busy}
            onChange={(event) => setText(event.target.value)}
          />
          <p className="field-note">
            {text.length}/{TEXT_MAX}
          </p>
        </div>
      ) : null}
      <div className="actions">
        <button type="button" className="btn primary" disabled={!outcome || busy || preparing} onClick={save}>
          {busy ? "남기는 중" : existing ? "고쳐 남기기" : "남기기"}
        </button>
        {existing ? (
          <button type="button" className="btn danger" disabled={busy} onClick={remove}>
            지우기
          </button>
        ) : null}
      </div>
    </Sheet>
  )
}
