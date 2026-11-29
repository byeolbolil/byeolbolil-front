"use client"

import { useEffect, useRef } from "react"
import { conditionsText, outcomeLabel, reportDateText, type SpotReport } from "@/lib/tonight/reports"
import { useMemberProfile } from "@/lib/tonight/use-member-profile"
import { ChevronIcon } from "./icons"
import { MoonBadge } from "./review-author"
import { ReportMediaRow, ReportText } from "./spot-reports"

interface ProfileScreenProps {
  memberId: number
  /** 오늘 밤의 날짜. 후기의 날짜를 "어젯밤"처럼 부르는 기준이다 */
  tonight: string
  /** 후기를 눌렀을 때. 그 명소의 장소 화면을 연다 */
  onOpenSpot: (report: SpotReport) => void
  /** 장소 화면을 받아 오는 중인 후기 */
  opening?: number | null
  onOpenMedia: (report: SpotReport, index: number) => void
  onClose: () => void
}

function ProfileReview({
  report,
  tonight,
  onOpenSpot,
  onOpenMedia,
  opening,
}: {
  report: SpotReport
  tonight: string
  opening: boolean
  onOpenSpot: () => void
  onOpenMedia: (index: number) => void
}) {
  const conditions = conditionsText(report.conditions)
  const media = report.media ?? []
  const spot = report.spotId != null
  return (
    <li className="review" data-outcome={report.outcome}>
      <div className="review-who">
        {spot ? (
          <button type="button" className="profile-spot" aria-busy={opening} disabled={opening} onClick={onOpenSpot}>
            <b className="review-name">{report.spotName}</b>
            {opening ? <small className="review-date">여는 중</small> : <ChevronIcon />}
          </button>
        ) : (
          <b className="review-name">지도에서 고른 곳</b>
        )}
        <small className="review-date">{reportDateText(report.nightDate, tonight)}</small>
      </div>
      <span className="review-outcome">{outcomeLabel(report.outcome)}</span>
      {conditions ? <span className="report-conditions">{conditions}</span> : null}
      {media.length > 0 ? <ReportMediaRow report={{ ...report, media }} onOpen={onOpenMedia} /> : null}
      {report.text ? <ReportText text={report.text} /> : null}
    </li>
  )
}

/**
 * 후기를 남긴 사람의 프로필. 달, 닉네임, 다녀온 밤 수와 사진 수, 그 사람의 후기를 늦은 밤부터 보여 준다.
 * 순위나 점수는 없다. 후기 화면 위에 덮이고, 앱이 브라우저 기록을 한 칸 쌓아 뒤로 가기로 닫힌다.
 */
export function ProfileScreen({ memberId, tonight, opening = null, onOpenSpot, onOpenMedia, onClose }: ProfileScreenProps) {
  const state = useMemberProfile(memberId)
  const backRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    backRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector(".bb .sheet-back")) onCloseRef.current()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      previous?.focus()
    }
  }, [])

  const profile = state.status === "ready" ? state.profile : null

  return (
    <div
      className="reviews-back profile-back"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="reviews profile" role="dialog" aria-modal="true" aria-label={profile ? `${profile.nickname} 프로필` : "프로필"}>
        <header className="reviews-head">
          <button ref={backRef} type="button" className="reviews-x" aria-label="닫기" onClick={onClose}>
            <ChevronIcon />
          </button>
          {profile ? (
            <>
              <MoonBadge stage={profile.moon} nights={profile.nights} size={36} />
              <div className="reviews-title">
                <h2>{profile.nickname}</h2>
                <small>
                  다녀온 밤 {profile.nights}
                  {profile.photos > 0 ? ` · 사진 ${profile.photos}장` : ""}
                </small>
              </div>
            </>
          ) : null}
        </header>
        <div className="reviews-body">
          {state.status === "loading" ? (
            <p className="calm">프로필을 받는 중이에요.</p>
          ) : state.status === "notFound" ? (
            <p className="calm">이 프로필은 볼 수 없어요.</p>
          ) : state.status === "failed" ? (
            <p className="calm">프로필을 받지 못했어요.</p>
          ) : (
            <>
              <ul className="review-list">
                {state.profile.reports.map((report) => (
                  <ProfileReview
                    key={report.reportId}
                    report={report}
                    tonight={tonight}
                    opening={opening === report.reportId}
                    onOpenSpot={() => onOpenSpot(report)}
                    onOpenMedia={(index) => onOpenMedia(report, index)}
                  />
                ))}
              </ul>
              {state.profile.hasNext ? (
                <button type="button" className="btn ghost profile-more" disabled={state.loadingMore} onClick={state.more}>
                  {state.loadingMore ? "받는 중" : state.moreFailed ? "받지 못했어요. 다시 받기" : "더 보기"}
                </button>
              ) : null}
            </>
          )}
        </div>
      </section>
    </div>
  )
}
