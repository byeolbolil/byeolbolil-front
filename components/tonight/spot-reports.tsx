"use client"

import { useState } from "react"
import { gearText, needsFold, shotText } from "@/lib/tonight/media"
import { isMoonStage } from "@/lib/tonight/profile"
import { outcomeLabel, reportWhenText, reviewSummary, type SpotReport } from "@/lib/tonight/reports"
import type { PlaceReportsState } from "@/lib/tonight/use-place-reports"
import { CameraIcon, ChevronIcon, PlayIcon } from "./icons"
import { MoonBadge } from "./review-author"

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

/**
 * 장소 화면의 후기 카드. 명소는 그 명소의 후기, 명소가 아닌 자리(직접 고른 위치의 북마크, 지도에서 고른 자리)는 그 좌표
 * 근처의 후기로 같은 모양을 그린다. 근처 후기가 한 쪽을 넘으면 "개 넘게"라고 적는다. 사진·후기 탭과 같은 것을 받아 쓴다.
 * 후기를 받지 않는 곳(체험 시설)이거나 받지 못했으면 아무것도 그리지 않는다.
 */
export function PlaceReviewCard({ state, tonight, onOpen }: { state: PlaceReportsState; tonight?: string; onOpen: () => void }) {
  if (state.status !== "ready") return null
  const title = state.kind === "spot" ? `후기 ${state.total}개` : `근처 후기 ${state.total}${state.more ? "개 넘게" : "개"}`
  return <ReviewCard title={title} recent={state.rows.map((row) => row.report)} tonight={tonight} onOpen={onOpen} />
}
