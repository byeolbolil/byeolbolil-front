"use client"

import { useEffect, useState } from "react"
import { reportsApi } from "@/lib/api/reports"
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
import { Sheet } from "./sheet"

interface ReportSheetProps {
  spotId: number
  name: string
  /** 오늘 밤의 날짜 */
  tonight: string
  /** 남기거나 지웠을 때. 문구는 앱이 알린다 */
  onDone: (kind: "saved" | "removed") => void
  onFailed: () => void
  onClose: () => void
}

/** 지금 한국 시간의 시. 브라우저의 시간대와 상관없이 한국 시간으로 본다 */
function seoulHour(): number {
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Seoul" }).format(new Date()))
}

/**
 * 다녀온 밤의 후기를 고르는 시트. 밤, 어땠는지, 현장 사정을 고른다. 그 밤에 이미 남겼으면 고른 것이 그대로 보이고 지울 수 있다.
 */
export function ReportSheet({ spotId, name, tonight, onDone, onFailed, onClose }: ReportSheetProps) {
  const nights = reportableNights(tonight)
  const [night, setNight] = useState(() => defaultReportNight(tonight, seoulHour()))
  const [mine, setMine] = useState<SpotReports | null>(null)
  const [outcome, setOutcome] = useState<ReportOutcome | null>(null)
  const [conditions, setConditions] = useState<ReportCondition[]>([])
  const [busy, setBusy] = useState(false)

  // 내가 남긴 후기를 받아 둔다. 밤을 바꾸면 그 밤의 후기로 채운다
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
  const existing = myReportOn(mine, night)
  useEffect(() => {
    setOutcome(existing?.outcome ?? null)
    setConditions(existing?.conditions ?? [])
  }, [existing?.reportId, existing?.outcome, existing?.conditions])

  const toggle = (condition: ReportCondition) =>
    setConditions((current) =>
      current.includes(condition) ? current.filter((item) => item !== condition) : [...current, condition],
    )

  const save = async () => {
    if (!outcome || busy) return
    setBusy(true)
    try {
      await reportsApi.save(spotId, night, { outcome, conditions })
      onDone("saved")
    } catch {
      setBusy(false)
      onFailed()
    }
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
      <div className="actions">
        <button type="button" className="btn primary" disabled={!outcome || busy} onClick={save}>
          {existing ? "고쳐 남기기" : "남기기"}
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
