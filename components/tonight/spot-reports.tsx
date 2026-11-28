"use client"

import { useEffect, useState } from "react"
import { reportsApi } from "@/lib/api/reports"
import { conditionsText, outcomeLabel, pastNightName, type SpotReports as Reports } from "@/lib/tonight/reports"

interface SpotReportsProps {
  spotId: number
  /** 오늘 밤의 날짜. 후기의 밤을 "어젯밤"처럼 부르는 기준이다 */
  tonight: string
  /** 후기를 남기거나 지우면 늘린다. 다시 받는다 */
  revision: number
  /** "다녀왔어요"를 눌렀을 때. 로그인하지 않았으면 앱이 로그인 창을 먼저 띄운다 */
  onWrite: () => void
}

/**
 * 장소 화면 아래의 다녀온 사람들의 후기. 후기가 없으면 "다녀왔어요" 버튼만 두고 자리를 차지하지 않는다.
 * 후기를 받지 않는 곳(체험 시설)이거나 받지 못했으면 아무것도 그리지 않는다.
 */
export function SpotReports({ spotId, tonight, revision, onWrite }: SpotReportsProps) {
  const [state, setState] = useState<{ spotId: number; reports: Reports | null; failed: boolean } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    reportsApi
      .list(spotId, controller.signal)
      .then((reports) => setState({ spotId, reports, failed: false }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ spotId, reports: null, failed: true })
      })
    return () => controller.abort()
  }, [spotId, revision])

  // 다른 장소로 넘어가면 앞 장소의 후기를 그리지 않는다
  const current = state?.spotId === spotId ? state : null
  if (!current || current.failed || !current.reports) return null
  const { recent } = current.reports

  return (
    <section className="spot-reports" aria-label="다녀온 사람들의 후기">
      {recent.length > 0 ? (
        <>
          <div className="sec-title">
            <h2>다녀온 사람들</h2>
          </div>
          <ul className="report-list">
            {recent.map((report) => {
              const conditions = conditionsText(report.conditions)
              return (
                <li key={report.reportId} data-outcome={report.outcome}>
                  <span className="report-head">
                    <b>{outcomeLabel(report.outcome)}</b>
                    <small>
                      {pastNightName(report.nightDate, tonight)} · {report.nickname}
                    </small>
                  </span>
                  {conditions ? <span className="report-conditions">{conditions}</span> : null}
                </li>
              )
            })}
          </ul>
        </>
      ) : null}
      <button type="button" className="btn wide report-write" onClick={onWrite}>
        다녀왔어요
      </button>
    </section>
  )
}
