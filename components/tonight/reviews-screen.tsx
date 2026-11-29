"use client"

import { useEffect, useRef, useState } from "react"
import { reportsApi } from "@/lib/api/reports"
import { conditionsText, hiddenReviewCount, outcomeLabel, reportDateText, reviewList, type SpotReport } from "@/lib/tonight/reports"
import { useSpotReports } from "@/lib/tonight/use-spot-reports"
import { CameraIcon, ChevronIcon } from "./icons"
import { ReviewAuthor } from "./review-author"
import { ReportMediaRow, ReportText } from "./spot-reports"

interface ReviewsScreenProps {
  spotId: number
  name: string
  /** 오늘 밤의 날짜. 후기의 날짜를 "어젯밤"처럼 부르는 기준이다 */
  tonight: string
  /** 후기를 남기거나 고치거나 지우면 늘린다. 다시 받는다 */
  revision: number
  /** "후기 남기기". 로그인하지 않았으면 앱이 로그인 창을 먼저 띄운다 */
  onWrite: () => void
  /** 내 후기의 고치기. 그 밤으로 후기 시트를 연다 */
  onEdit: (report: SpotReport) => void
  /** 내 후기를 지웠거나 지우지 못했을 때. 문구는 앱이 알린다 */
  onRemoved: (ok: boolean) => void
  onOpenMedia: (report: SpotReport, index: number) => void
  /** 닉네임을 눌렀을 때. 그 사람의 프로필을 연다 */
  onOpenProfile: (memberId: number) => void
  onClose: () => void
}

/** 후기 하나. 첫 줄은 닉네임과 그 옆의 달, 날짜다. 닉네임을 누르면 프로필이 열린다 */
function ReviewItem({
  report,
  mine,
  tonight,
  removing,
  onOpenMedia,
  onOpenProfile,
  onEdit,
  onRemove,
}: {
  report: SpotReport
  mine: boolean
  tonight: string
  removing: boolean
  onOpenMedia: (index: number) => void
  onOpenProfile: (memberId: number) => void
  onEdit: () => void
  onRemove: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const conditions = conditionsText(report.conditions)
  const media = report.media ?? []
  return (
    <li className="review" data-outcome={report.outcome} data-mine={mine ? "true" : undefined}>
      <div className="review-who">
        <ReviewAuthor nickname={report.nickname} moon={report.moon} memberId={report.memberId} onOpenProfile={onOpenProfile} />
        <small className="review-date">{reportDateText(report.nightDate, tonight)}</small>
      </div>
      <span className="review-outcome">{outcomeLabel(report.outcome)}</span>
      {conditions ? <span className="report-conditions">{conditions}</span> : null}
      {media.length > 0 ? <ReportMediaRow report={{ ...report, media }} onOpen={onOpenMedia} /> : null}
      {report.text ? <ReportText text={report.text} /> : null}
      {mine ? (
        // 다음 차례에 남의 후기에도 이 줄에 "위치 보기"가 붙는다
        <div className="review-actions">
          {confirming ? (
            <>
              <span className="review-confirm">지울까요?</span>
              <button type="button" className="btn danger" disabled={removing} onClick={onRemove}>
                {removing ? "지우는 중" : "지우기"}
              </button>
              <button type="button" className="btn ghost" disabled={removing} onClick={() => setConfirming(false)}>
                그만두기
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn ghost" onClick={onEdit}>
                고치기
              </button>
              <button type="button" className="btn ghost" onClick={() => setConfirming(true)}>
                지우기
              </button>
            </>
          )}
        </div>
      ) : null}
    </li>
  )
}

/**
 * 명소 하나의 후기 화면. 좁은 화면에서는 화면 전체를, 넓은 화면에서는 가운데 창을 덮는다.
 * 다녀온 밤이 늦은 후기부터 보여 주고, 아래에 늘 "후기 남기기"를 둔다. 내 후기는 그 자리에서 고치고 지운다.
 * 이 화면 위로 후기 시트, 큰 사진, 로그인 창이 열린다. 앱이 브라우저 기록을 한 칸 쌓아 뒤로 가기로 닫힌다.
 * 머리 아래는 다음 차례의 "이 근처/전국" 범위 자리다.
 */
export function ReviewsScreen({ spotId, name, tonight, revision, onWrite, onEdit, onRemoved, onOpenMedia, onOpenProfile, onClose }: ReviewsScreenProps) {
  const state = useSpotReports(spotId, revision)
  const [removing, setRemoving] = useState<number | null>(null)
  const backRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    backRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      // 위에 시트나 프로필이 떠 있으면 Esc는 그것을 닫는다
      if (event.key === "Escape" && !document.querySelector(".bb .sheet-back, .bb .profile-back")) onCloseRef.current()
    }
    document.addEventListener("keydown", onKeyDown)
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      document.body.style.overflow = overflow
      previous?.focus()
    }
  }, [])

  const remove = async (report: SpotReport) => {
    if (removing !== null) return
    setRemoving(report.reportId)
    try {
      await reportsApi.remove(spotId, report.nightDate)
      onRemoved(true)
    } catch {
      onRemoved(false)
    } finally {
      setRemoving(null)
    }
  }

  const rows = state.status === "ready" ? reviewList(state.reports) : []
  const total = state.status === "ready" ? Math.max(state.reports.total, rows.length) : null
  // 서버는 최근 후기를 20개까지만 준다. 그보다 지난 남의 후기는 몇 개인지만 적어 둔다
  const hidden = state.status === "ready" ? hiddenReviewCount(state.reports) : 0
  const gapAt = rows.findIndex((row) => row.beyond)
  const gap = hidden > 0 ? (
    <li key="gap" className="review-gap">
      더 지난 후기 {hidden}개는 아직 볼 수 없어요
    </li>
  ) : null

  return (
    <div
      className="reviews-back"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="reviews" role="dialog" aria-modal="true" aria-label={`${name} 후기`}>
        <header className="reviews-head">
          <button ref={backRef} type="button" className="reviews-x" aria-label="닫기" onClick={onClose}>
            <ChevronIcon />
          </button>
          <div className="reviews-title">
            <h2>{name}</h2>
            {total ? <small>후기 {total}개</small> : null}
          </div>
        </header>
        <div className="reviews-body">
          {state.status === "loading" ? (
            <p className="calm">후기를 받는 중이에요.</p>
          ) : state.status === "failed" ? (
            <p className="calm">후기를 받지 못했어요.</p>
          ) : rows.length === 0 ? (
            <div className="reviews-empty">
              <CameraIcon />
              <b>첫 후기를 남겨 보세요</b>
            </div>
          ) : (
            <ul className="review-list">
              {rows.map(({ report, mine }, index) => [
                index === gapAt ? gap : null,
                <ReviewItem
                  key={report.reportId}
                  report={report}
                  mine={mine}
                  tonight={tonight}
                  removing={removing === report.reportId}
                  onOpenMedia={(index) => onOpenMedia(report, index)}
                  onOpenProfile={onOpenProfile}
                  onEdit={() => onEdit(report)}
                  onRemove={() => void remove(report)}
                />,
              ])}
              {gapAt < 0 ? gap : null}
            </ul>
          )}
        </div>
        <footer className="reviews-foot">
          <button type="button" className="btn primary" onClick={onWrite}>
            후기 남기기
          </button>
        </footer>
      </section>
    </div>
  )
}
