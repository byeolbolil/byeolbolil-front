"use client"

import { useEffect, useRef, useState } from "react"
import { reportsApi } from "@/lib/api/reports"
import type { PlacedReport } from "@/lib/tonight/reports"
import type { PagedReportsState } from "@/lib/tonight/use-paged-reports"
import { CameraIcon } from "./icons"
import { PlacedList } from "./reviews-screen"

interface ReviewFeedProps {
  /** 전국의 최근 후기. 앱이 받아 들고 있어서 장소 화면에 다녀와도 받은 쪽과 스크롤이 그대로다 */
  state: PagedReportsState
  loadMore: () => void
  /** 처음부터 다시 받는다. 받지 못했을 때의 다시 받기 */
  onReload: () => void
  /** 오늘 밤의 날짜. 후기의 날짜를 "어젯밤"처럼 부르는 기준이다 */
  tonight: string
  /** 장소 화면을 받아 오는 중인 후기 */
  opening: number | null
  /** 후기가 남은 곳을 눌렀을 때. 명소면 장소 화면을, 위치를 공개한 자리면 지도의 그 자리를 연다 */
  onOpenPlace: (report: PlacedReport) => void
  onEdit: (report: PlacedReport) => void
  /** 내 후기를 지웠거나 지우지 못했을 때. 문구는 앱이 알린다 */
  onRemoved: (ok: boolean) => void
  onOpenMedia: (report: PlacedReport, index: number) => void
  onOpenProfile: (memberId: number) => void
}

/** 받는 동안의 자리. 사진이 붙은 후기 하나만큼의 높이다 */
function FeedSkeleton() {
  return (
    <div className="feed-skel" role="status" aria-label="후기를 불러오는 중">
      {[0, 1].map((key) => (
        <div key={key} className="feed-skel-item" aria-hidden="true">
          <i style={{ width: "40%" }} />
          <i style={{ width: "28%" }} />
          <i className="media" />
          <i style={{ width: "72%" }} />
        </div>
      ))}
    </div>
  )
}

/**
 * 후기 탭. 전국에서 최근에 올라온 후기를 올라온 순서대로 보여 준다. 후기 화면의 전국 목록과 같은 줄을 쓰고, 사진과 영상을
 * 크게 놓는다. 후기가 남은 곳을 누르면 그 장소로 가고, 닉네임을 누르면 프로필이 열린다. 아래에 닿으면 다음 쪽을 받는다.
 */
export function ReviewFeed({
  state,
  loadMore,
  onReload,
  tonight,
  opening,
  onOpenPlace,
  onEdit,
  onRemoved,
  onOpenMedia,
  onOpenProfile,
}: ReviewFeedProps) {
  const [removing, setRemoving] = useState<number | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const loadMoreRef = useRef(loadMore)
  loadMoreRef.current = loadMore
  const canLoadMore = state.status === "ready" && state.hasNext && state.more === "idle"

  // 목록 끝이 화면에 들어오면 다음 쪽을 받는다. 받지 못했으면 저절로 다시 받지 않고 버튼을 남긴다
  useEffect(() => {
    const node = endRef.current
    if (!node || !canLoadMore || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMoreRef.current()
      },
      { rootMargin: "600px 0px" },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [canLoadMore])

  const remove = async (report: PlacedReport) => {
    if (removing !== null) return
    setRemoving(report.reportId)
    try {
      await reportsApi.removeById(report.reportId)
      onRemoved(true)
    } catch {
      onRemoved(false)
    } finally {
      setRemoving(null)
    }
  }

  return (
    <section className="feed" aria-label="최근 후기">
      <div className="sec-title">
        <h2>최근 후기</h2>
      </div>
      {state.status === "loading" ? (
        <FeedSkeleton />
      ) : state.status === "failed" ? (
        <div className="feed-failed">
          <p className="calm">후기를 불러오지 못했어요.</p>
          <button type="button" className="btn" onClick={onReload}>
            다시 불러오기
          </button>
        </div>
      ) : state.reports.length === 0 ? (
        <div className="reviews-empty">
          <CameraIcon />
          <b>아직 올라온 후기가 없어요</b>
        </div>
      ) : (
        <>
          <PlacedList
            state={state}
            tonight={tonight}
            removing={removing}
            onLoadMore={loadMore}
            onOpenMedia={onOpenMedia}
            onOpenProfile={onOpenProfile}
            onEdit={onEdit}
            onRemove={(report) => void remove(report)}
            // 후기가 남은 곳이 버튼이라 위치 보기는 따로 두지 않는다
            onShowOnMap={onOpenPlace}
            onOpenPlace={onOpenPlace}
            opening={opening}
          />
          <div ref={endRef} className="feed-end" aria-hidden="true" />
        </>
      )}
    </section>
  )
}
