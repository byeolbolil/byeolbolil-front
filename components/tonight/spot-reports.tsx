"use client"

import { useEffect, useState } from "react"
import { reportsApi } from "@/lib/api/reports"
import { gearText, needsFold, shotText } from "@/lib/tonight/media"
import { conditionsText, outcomeLabel, pastNightName, type SpotReport, type SpotReports as Reports } from "@/lib/tonight/reports"
import { PlayIcon } from "./icons"

interface SpotReportsProps {
  spotId: number
  /** 오늘 밤의 날짜. 후기의 밤을 "어젯밤"처럼 부르는 기준이다 */
  tonight: string
  /** 후기를 남기거나 지우면 늘린다. 다시 받는다 */
  revision: number
  /** "다녀왔어요"를 눌렀을 때. 로그인하지 않았으면 앱이 로그인 창을 먼저 띄운다 */
  onWrite: () => void
  /** 사진이나 영상을 눌렀을 때. 크게 여는 것은 앱이 한다 */
  onOpenMedia: (report: SpotReport, index: number) => void
}

/** 후기의 글. 앞 세 줄만 보이고 누르면 전체가 열린다 */
function ReportText({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  if (!needsFold(text)) return <p className="report-text">{text}</p>
  return (
    <button
      type="button"
      className={open ? "report-text" : "report-text folded"}
      aria-expanded={open}
      onClick={() => setOpen((value) => !value)}
    >
      {text}
    </button>
  )
}

/** 후기에 붙은 사진과 영상. 영상은 소리 없이 반복해 튼다 */
function ReportMediaRow({ report, onOpen }: { report: SpotReport; onOpen: (index: number) => void }) {
  const first = report.media[0]
  const gear = gearText(first.gear)
  const shot = shotText(first.shot, { withCamera: !gear })
  return (
    <>
      <div className="report-media">
        {report.media.map((media, index) => (
          <button
            key={media.mediaId}
            type="button"
            className="report-thumb"
            data-kind={media.kind}
            aria-label={media.kind === "VIDEO" ? "영상 크게 보기" : "사진 크게 보기"}
            onClick={() => onOpen(index)}
          >
            {media.kind === "VIDEO" ? (
              <>
                <video src={media.url} poster={media.thumbUrl} muted loop autoPlay playsInline preload="metadata" />
                <PlayIcon />
              </>
            ) : (
              <img src={media.thumbUrl} alt="" loading="lazy" />
            )}
          </button>
        ))}
      </div>
      {gear || shot ? (
        <span className="report-gear">
          {gear ? <b>{gear}</b> : null}
          {gear && shot ? " · " : null}
          {shot}
        </span>
      ) : null}
    </>
  )
}

/**
 * 장소 화면 아래의 다녀온 사람들의 후기. 후기가 없으면 "다녀왔어요" 버튼만 두고 자리를 차지하지 않는다.
 * 사진이나 영상이 붙은 후기는 작은 사진과 장비, 촬영 정보, 글을 함께 보여 준다.
 * 후기를 받지 않는 곳(체험 시설)이거나 받지 못했으면 아무것도 그리지 않는다.
 */
export function SpotReports({ spotId, tonight, revision, onWrite, onOpenMedia }: SpotReportsProps) {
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
              const media = report.media ?? []
              return (
                <li key={report.reportId} data-outcome={report.outcome}>
                  <span className="report-head">
                    <b>{outcomeLabel(report.outcome)}</b>
                    <small>
                      {pastNightName(report.nightDate, tonight)} · {report.nickname}
                    </small>
                  </span>
                  {conditions ? <span className="report-conditions">{conditions}</span> : null}
                  {media.length > 0 ? (
                    <ReportMediaRow report={{ ...report, media }} onOpen={(index) => onOpenMedia(report, index)} />
                  ) : null}
                  {report.text ? <ReportText text={report.text} /> : null}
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
