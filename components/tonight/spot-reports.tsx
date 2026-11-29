"use client"

import { useMemo, useState } from "react"
import { gearText, needsFold, shotText } from "@/lib/tonight/media"
import { isMoonStage } from "@/lib/tonight/profile"
import { outcomeLabel, reportWhenText, reviewSummary, type SpotReport } from "@/lib/tonight/reports"
import { useNearbyReports } from "@/lib/tonight/use-paged-reports"
import { useSpotReports } from "@/lib/tonight/use-spot-reports"
import { CameraIcon, ChevronIcon, PlayIcon } from "./icons"
import { MoonBadge } from "./review-author"

interface SpotReportsProps {
  spotId: number
  /** 후기를 남기거나 고치거나 지우면 늘린다. 다시 받는다 */
  revision: number
  /** 오늘 밤의 날짜. 가장 최근 후기의 다녀온 밤을 "어젯밤"처럼 부르는 기준이다. 없으면 날짜를 적지 않는다 */
  tonight?: string
  /** 카드를 눌렀을 때. 후기 화면을 연다 */
  onOpen: () => void
}

/** 후기의 글. 앞 세 줄만 보이고 누르면 전체가 열린다 */
export function ReportText({ text }: { text: string }) {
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
export function ReportMediaRow({ report, onOpen }: { report: SpotReport; onOpen: (index: number) => void }) {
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
 * 장소 화면의 후기 카드. 폭을 다 써서 지나치지 않게 한다. 후기가 있으면 최근 사진 몇 장과 후기 수, 가장 최근 후기 한 줄을,
 * 없으면 카메라와 첫 후기를 남기라는 말을 보여 준다. 누르면 후기 화면이 열린다.
 */
function ReviewCard({ title, recent, tonight, onOpen }: { title: string; recent: SpotReport[]; tonight?: string; onOpen: () => void }) {
  const { thumbUrls, latest } = reviewSummary({ recent })
  return (
    <button type="button" className="review-card" data-empty={latest ? undefined : "true"} onClick={onOpen}>
      {thumbUrls.length > 0 ? (
        <span className="review-card-thumbs" aria-hidden="true">
          {thumbUrls.map((url) => (
            <img key={url} src={url} alt="" loading="lazy" />
          ))}
        </span>
      ) : (
        <span className="review-card-icon" aria-hidden="true">
          <CameraIcon />
        </span>
      )}
      <span className="review-card-text">
        {latest ? (
          <>
            <b>{title}</b>
            <small>
              <em>{latest.nickname}</em>
              {isMoonStage(latest.moon) ? <MoonBadge stage={latest.moon} size={13} /> : null} {latest.text ?? outcomeLabel(latest.outcome)}
            </small>
            {tonight ? <small className="review-card-when">{reportWhenText(latest, tonight)}</small> : null}
          </>
        ) : (
          <b>첫 후기를 남겨 보세요</b>
        )}
      </span>
      <ChevronIcon />
    </button>
  )
}

/** 명소의 후기 카드. 후기를 받지 않는 곳(체험 시설)이거나 받지 못했으면 아무것도 그리지 않는다 */
export function SpotReports({ spotId, revision, tonight, onOpen }: SpotReportsProps) {
  const state = useSpotReports(spotId, revision)
  if (state.status !== "ready") return null
  const { reports } = state
  return <ReviewCard title={`후기 ${Math.max(reports.total, reports.recent.length)}개`} recent={reports.recent} tonight={tonight} onOpen={onOpen} />
}

interface PointReportsProps {
  lat: number
  lon: number
  /** 후기를 남기거나 고치거나 지우면 늘린다. 다시 받는다 */
  revision: number
  tonight?: string
  /** 카드를 눌렀을 때. 그 자리의 후기 화면을 연다 */
  onOpen: () => void
}

/**
 * 명소가 아닌 자리(직접 고른 위치의 북마크, 지도에서 고른 자리)의 후기 카드. 그 좌표 근처(서버 기본 반경)의 후기로
 * 명소의 카드와 같은 모양을 그린다. 한 쪽을 넘으면 "개 넘게"라고 적는다. 받지 못했으면 아무것도 그리지 않는다.
 */
export function PointReports({ lat, lon, revision, tonight, onOpen }: PointReportsProps) {
  const center = useMemo(() => ({ lat, lon }), [lat, lon])
  const { state } = useNearbyReports(center, revision)
  if (state.status !== "ready") return null
  const count = state.reports.length
  return <ReviewCard title={`근처 후기 ${count}${state.hasNext ? "개 넘게" : "개"}`} recent={state.reports} tonight={tonight} onOpen={onOpen} />
}
