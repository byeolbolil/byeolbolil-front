"use client"

import { useState } from "react"
import { reportsApi } from "@/lib/api/reports"
import { galleryOf, slidesOf, type GalleryItem } from "@/lib/tonight/photo-summary"
import { reportPlaceLine, type PlacedReport, type SpotReport } from "@/lib/tonight/reports"
import type { PlaceReportsState } from "@/lib/tonight/use-place-reports"
import { CameraIcon } from "./icons"
import { ReviewItem } from "./reviews-screen"

interface PlacePhotosProps {
  state: PlaceReportsState
  tonight: string
  /** 큰 사진 보기를 연다. 격자에서 열면 이 장소의 사진 사이를, 후기의 작은 사진에서 열면 그 후기의 것 사이를 넘긴다 */
  onOpenMedia: (items: GalleryItem[], index: number) => void
  onWrite: () => void
  /** 후기 화면(이 근처, 전국)을 연다. */
  onOpenAll: () => void
  onOpenProfile: (memberId: number) => void
  /** 명소의 후기를 지울 때 쓴다. 명소가 아닌 자리의 후기는 후기 번호로 지운다 */
  spotId?: number
  /** 내 후기를 고친다 */
  onEdit: (report: SpotReport) => void
  /** 내 후기를 지웠거나 지우지 못했을 때 */
  onRemoved: (ok: boolean) => void
  /** 후기 남기기를 보통 버튼으로 둘지. 장소 화면 아래 막대의 이날 밤에 가기가 강조색 버튼일 때 낮춘다 */
  quietWrite?: boolean
}

/** 격자에 보이는 사진 수. 넘으면 마지막 칸에 남은 수를 적고, 누르면 큰 사진 보기에서 이어 넘긴다 */
const GRID_MAX = 9

/**
 * 장소 화면의 사진·후기 탭. 위는 다녀온 사람들의 사진 격자(3열, 아홉 칸까지), 아래는 후기 목록이다. 사진은 격자에서 크게 보므로
 * 후기 목록의 사진은 작은 줄로 줄인다(.place-photos .report-media). 명소가 아닌 자리는 근처 후기를 보여 준다.
 * 사진도 후기도 없으면 첫 사진을 부탁하고 후기 남기기를 둔다.
 */
export function PlacePhotos({ state, tonight, onOpenMedia, onWrite, onOpenAll, onOpenProfile, spotId, onEdit, onRemoved, quietWrite = false }: PlacePhotosProps) {
  const [removing, setRemoving] = useState<number | null>(null)
  if (state.status === "loading") return <p className="calm place-photos-wait">사진과 후기를 불러오는 중이에요.</p>
  if (state.status === "failed") return <p className="calm place-photos-wait">사진과 후기를 불러오지 못했어요.</p>
  const remove = async (report: SpotReport) => {
    if (removing !== null) return
    setRemoving(report.reportId)
    try {
      if (state.kind === "spot" && spotId !== undefined && report.spotId !== null) await reportsApi.remove(spotId, report.nightDate)
      else await reportsApi.removeById(report.reportId)
      onRemoved(true)
    } catch {
      onRemoved(false)
    } finally {
      setRemoving(null)
    }
  }
  const gallery = galleryOf(state.rows.map((row) => row.report))
  const write = (
    <button type="button" className={quietWrite ? "btn" : "btn primary"} onClick={onWrite}>
      후기 남기기
    </button>
  )
  if (state.rows.length === 0) {
    return (
      <div className="place-photos">
        <div className="reviews-empty place-photos-empty">
          <CameraIcon />
          <b>첫 사진을 올려 주세요</b>
        </div>
        <div className="actions">{write}</div>
      </div>
    )
  }
  return (
    <div className="place-photos">
      {gallery.length > 0 ? (
        <div className="photo-grid" role="list" aria-label="다녀온 사람들의 사진">
          {gallery.slice(0, GRID_MAX).map((item, index) => {
            const media = item.report.media[item.mediaIndex]
            const more = index === GRID_MAX - 1 ? gallery.length - GRID_MAX : 0
            return (
              <button
                key={`${item.report.reportId}/${media.mediaId}`}
                type="button"
                role="listitem"
                className="photo-cell"
                aria-label={more > 0 ? `사진 ${more}장 더 보기` : `${item.report.nickname}님의 사진 크게 보기`}
                onClick={() => onOpenMedia(gallery, index)}
              >
                <img src={media.thumbUrl} alt="" loading="lazy" />
                {more > 0 ? <span className="photo-more">+{more}</span> : null}
              </button>
            )
          })}
        </div>
      ) : null}
      <ul className="review-list">
        {state.rows.map(({ report, mine }) => (
          <ReviewItem
            key={report.reportId}
            report={report}
            mine={mine}
            tonight={tonight}
            place={state.kind === "near" ? reportPlaceLine(report as PlacedReport) : undefined}
            onOpenMedia={(index) => onOpenMedia(slidesOf(report), index)}
            onOpenProfile={onOpenProfile}
            removing={removing === report.reportId}
            onEdit={() => onEdit(report)}
            onRemove={() => void remove(report)}
          />
        ))}
      </ul>
      <div className="actions">
        {write}
        <button type="button" className="btn" onClick={onOpenAll}>
          모든 후기
        </button>
      </div>
    </div>
  )
}
