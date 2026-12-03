"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { reportsApi } from "@/lib/api/reports"
import type { ReviewsTarget } from "@/lib/tonight/report-map"
import {
  NEARBY_RADIUS_KM,
  canShowOnMap,
  conditionsText,
  hiddenReviewCount,
  outcomeLabel,
  reportPlaceLine,
  reviewList,
  type PlacedReport,
  type SpotReport,
} from "@/lib/tonight/reports"
import { useNearbyReports, useRecentReports, type PagedReportsState } from "@/lib/tonight/use-paged-reports"
import { useSpotReports } from "@/lib/tonight/use-spot-reports"
import { useMemberId } from "@/lib/tonight/use-place-reports"
import { CameraIcon, ChevronIcon, PinIcon } from "./icons"
import { ReviewAuthor, ReviewWhen } from "./review-author"
import { ReportMediaRow, ReportText } from "./spot-reports"

/** 후기 화면의 범위. 이 근처는 그 장소와 반경 안의 후기, 전국은 최근에 올라온 순서다 */
type Scope = "near" | "all"

interface ReviewsScreenProps {
  /** 연 곳. 명소면(`spotId`) 그 장소의 후기와 근처 후기를 나눠 보여 주고, 아니면 그 자리의 근처 후기를 보여 준다 */
  target: ReviewsTarget
  /** 오늘 밤의 날짜. 후기의 날짜를 "어젯밤"처럼 부르는 기준이다 */
  tonight: string
  /** 후기를 남기거나 고치거나 지우면 늘린다. 다시 받는다 */
  revision: number
  /** "후기 남기기". 로그인하지 않았으면 앱이 로그인 창을 먼저 띄운다 */
  onWrite: () => void
  /** 이 장소의 내 후기를 고친다. 그 밤으로 후기 시트를 연다 */
  onEdit: (report: SpotReport) => void
  /** 근처나 전국 목록의 내 후기를 고친다. 명소 후기면 그 명소의 시트를, 좌표 후기면 좌표 후기 시트를 연다 */
  onEditPlaced: (report: PlacedReport) => void
  /** 남의 후기의 위치 보기. 후기 화면을 닫고 지도를 그 자리로 옮긴다 */
  onShowOnMap: (report: PlacedReport & { latitude: number; longitude: number }) => void
  /** 내 후기를 지웠거나 지우지 못했을 때. 문구는 앱이 알린다 */
  onRemoved: (ok: boolean) => void
  onOpenMedia: (report: SpotReport, index: number) => void
  /** 닉네임을 눌렀을 때. 그 사람의 프로필을 연다 */
  onOpenProfile: (memberId: number) => void
  onClose: () => void
}

/**
 * 후기 하나. 첫 줄은 닉네임과 그 옆의 달, 그 아래는 다녀온 밤과 올린 날이다. 닉네임을 누르면 프로필이 열린다.
 * 내 후기의 수정과 삭제는 `onEdit`과 `onRemove`를 넘길 때만 둔다
 */
export function ReviewItem({
  report,
  mine,
  tonight,
  removing = false,
  place,
  onOpenMedia,
  onOpenProfile,
  onEdit,
  onRemove,
  onShowOnMap,
  onOpenPlace,
  opening = false,
}: {
  report: SpotReport
  mine: boolean
  tonight: string
  removing?: boolean
  /** 근처나 전국 목록에서 후기가 남은 곳과 거리. 이 장소의 후기에는 없다 */
  place?: string
  /** 있으면 후기가 남은 곳이 버튼이 된다(후기 탭). 명소면 장소 화면을, 공개한 자리면 지도의 그 자리를 연다 */
  onOpenPlace?: () => void
  /** 그 장소 화면을 받아 오는 중인지 */
  opening?: boolean
  onOpenMedia: (index: number) => void
  onOpenProfile: (memberId: number) => void
  onEdit?: () => void
  onRemove?: () => void
  /** 위치를 공개한 남의 후기에만 있다 */
  onShowOnMap?: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const conditions = conditionsText(report.conditions)
  const media = report.media ?? []
  return (
    <li className="review" data-outcome={report.outcome} data-mine={mine ? "true" : undefined}>
      <div className="review-who">
        <ReviewAuthor nickname={report.nickname} moon={report.moon} memberId={report.memberId} onOpenProfile={onOpenProfile} />
        {mine && onEdit && onRemove ? (
          // 일반 게시물처럼 닉네임 줄의 오른쪽 끝에 회색 글자로만 둔다
          <div className="review-own">
            {confirming ? (
              <>
                <span className="review-confirm">삭제할까요?</span>
                <button type="button" className="review-act danger" disabled={removing} onClick={onRemove}>
                  {removing ? "삭제하는 중" : "삭제"}
                </button>
                <button type="button" className="review-act" disabled={removing} onClick={() => setConfirming(false)}>
                  취소
                </button>
              </>
            ) : (
              <>
                <button type="button" className="review-act" onClick={onEdit}>
                  수정
                </button>
                <button type="button" className="review-act" onClick={() => setConfirming(true)}>
                  삭제
                </button>
              </>
            )}
          </div>
        ) : null}
      </div>
      <ReviewWhen report={report} tonight={tonight} />
      {place && onOpenPlace ? (
        <button type="button" className="review-place review-place-link" aria-busy={opening} disabled={opening} onClick={onOpenPlace}>
          <PinIcon />
          <span>{place}</span>
          {opening ? <small>여는 중</small> : null}
        </button>
      ) : place ? (
        <span className="review-place">{place}</span>
      ) : null}
      <span className="review-outcome">{outcomeLabel(report.outcome)}</span>
      {conditions ? <span className="report-conditions">{conditions}</span> : null}
      {media.length > 0 ? <ReportMediaRow report={{ ...report, media }} onOpen={onOpenMedia} /> : null}
      {report.text ? <ReportText text={report.text} /> : null}
      {!(mine && onEdit && onRemove) && onShowOnMap ? (
        <div className="review-actions">
          <button type="button" className="btn tool" onClick={onShowOnMap}>
            위치 보기
          </button>
        </div>
      ) : null}
    </li>
  )
}

/**
 * 근처나 전국의 후기 목록. 이 장소의 후기처럼 닉네임 옆에 달이 붙고 닉네임을 누르면 프로필이 열린다.
 * 내 후기는 그 자리에서 고치고 지우고, 남의 후기는 위치를 공개했으면 지도에서 본다.
 * `onOpenPlace`를 주면(후기 탭) 위치 보기 대신 후기가 남은 곳이 버튼이 된다. 명소도 좌표도 없는 후기는 그대로 글자다
 */
export function PlacedList({
  state,
  tonight,
  removing,
  onLoadMore,
  onOpenMedia,
  onOpenProfile,
  onEdit,
  onRemove,
  onShowOnMap,
  onOpenPlace,
  opening = null,
}: {
  state: Extract<PagedReportsState, { status: "ready" }>
  tonight: string
  removing: number | null
  onLoadMore: () => void
  onOpenMedia: (report: PlacedReport, index: number) => void
  onOpenProfile: (memberId: number) => void
  onEdit: (report: PlacedReport) => void
  onRemove: (report: PlacedReport) => void
  onShowOnMap: (report: PlacedReport & { latitude: number; longitude: number }) => void
  onOpenPlace?: (report: PlacedReport) => void
  /** 장소 화면을 받아 오는 중인 후기 */
  opening?: number | null
}) {
  return (
    <>
      <ul className="review-list">
        {state.reports.map((report) => (
          <ReviewItem
            key={report.reportId}
            report={report}
            mine={report.mine}
            tonight={tonight}
            removing={removing === report.reportId}
            place={reportPlaceLine(report)}
            onOpenMedia={(index) => onOpenMedia(report, index)}
            onOpenProfile={onOpenProfile}
            onEdit={() => onEdit(report)}
            onRemove={() => onRemove(report)}
            onShowOnMap={!onOpenPlace && !report.mine && canShowOnMap(report) ? () => onShowOnMap(report) : undefined}
            onOpenPlace={onOpenPlace && (report.spotId !== null || canShowOnMap(report)) ? () => onOpenPlace(report) : undefined}
            opening={opening === report.reportId}
          />
        ))}
      </ul>
      {state.hasNext || state.more === "failed" ? (
        <button type="button" className="btn ghost review-more" disabled={state.more === "loading"} onClick={onLoadMore}>
          {state.more === "loading" ? "불러오는 중" : state.more === "failed" ? "불러오지 못했어요. 다시 불러오기" : "더 보기"}
        </button>
      ) : null}
    </>
  )
}

/**
 * 후기 화면. 좁은 화면에서는 화면 전체를, 넓은 화면에서는 가운데 창을 덮는다.
 * 범위는 "이 근처"와 "전국"이다. 명소에서 열면 이 근처는 그 장소의 후기와 반경 안의 다른 후기를 나눠 보여 준다. 다른 곳의
 * 현장 사정이 이 장소 이야기로 읽히지 않게 섞지 않는다. 지도에서 고른 자리에서 열면 그 자리의 근처 후기만 있다.
 * 전국은 최근에 올라온 순서다. 아래에 늘 "후기 남기기"를 두고, 내 후기는 그 자리에서 고치고 지운다.
 * 이 화면 위로 후기 시트, 큰 사진, 로그인 창이 열린다. 앱이 브라우저 기록을 한 칸 쌓아 뒤로 가기로 닫힌다.
 */
export function ReviewsScreen({
  target,
  tonight,
  revision,
  onWrite,
  onEdit,
  onEditPlaced,
  onRemoved,
  onOpenMedia,
  onOpenProfile,
  onShowOnMap,
  onClose,
}: ReviewsScreenProps) {
  const [scope, setScope] = useState<Scope>("near")
  const spotId = target.spotId ?? null
  // 명소의 후기는 명소의 후기 API로 받는다. 내 후기(가려진 사진까지)와 보이지 않는 후기 수가 그쪽에만 있다
  const memberId = useMemberId()
  const spotState = useSpotReports(spotId, revision)
  const spot = spotId !== null ? spotState : null
  const nearby = useNearbyReports(
    scope !== "near"
      ? null
      : spotId !== null
        ? { spotId, radiusKm: target.radiusKm }
        : { lat: target.lat, lon: target.lon, radiusKm: target.radiusKm },
    revision,
  )
  const recent = useRecentReports(scope === "all", revision)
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

  const removeWith = async (reportId: number, request: () => Promise<void>) => {
    if (removing !== null) return
    setRemoving(reportId)
    try {
      await request()
      onRemoved(true)
    } catch {
      onRemoved(false)
    } finally {
      setRemoving(null)
    }
  }
  const remove = (report: SpotReport) => {
    // 명소 바로 옆의 내 좌표 후기는 명소 주소로 지우면 안 된다(`isOwnAdjacent`)
    if (report.spotId === null) void removeWith(report.reportId, () => reportsApi.removeById(report.reportId))
    else if (spotId !== null) void removeWith(report.reportId, () => reportsApi.remove(spotId, report.nightDate))
  }
  const removePlaced = (report: PlacedReport) => void removeWith(report.reportId, () => reportsApi.removeById(report.reportId))

  const rows = spot?.status === "ready" ? reviewList(spot.reports, memberId) : []
  const total = spot?.status === "ready" ? Math.max(spot.reports.total, rows.length) : null
  // 서버는 최근 후기를 20개까지만 준다. 그보다 지난 남의 후기는 몇 개인지만 적어 둔다
  const hidden = spot?.status === "ready" ? hiddenReviewCount(spot.reports) : 0
  const gapAt = rows.findIndex((row) => row.beyond)
  const gap = hidden > 0 ? (
    <li key="gap" className="review-gap">
      더 지난 후기 {hidden}개는 아직 볼 수 없어요
    </li>
  ) : null
  const radius = target.radiusKm ?? NEARBY_RADIUS_KM
  const nearbyRows = nearby.state.status === "ready" && nearby.state.reports.length > 0 ? nearby.state : null

  const placedList = (paged: Extract<PagedReportsState, { status: "ready" }>, loadMore: () => void) => (
    <PlacedList
      state={paged}
      tonight={tonight}
      removing={removing}
      onLoadMore={loadMore}
      onOpenMedia={onOpenMedia}
      onOpenProfile={onOpenProfile}
      onEdit={onEditPlaced}
      onRemove={removePlaced}
      onShowOnMap={onShowOnMap}
    />
  )
  const empty = (text: string, compact = false) => (
    <div className="reviews-empty" data-compact={compact ? "true" : undefined}>
      <CameraIcon />
      <b>{text}</b>
    </div>
  )
  const loading = <p className="calm">후기를 불러오는 중이에요.</p>
  const failed = <p className="calm">후기를 불러오지 못했어요.</p>

  let body: ReactNode
  if (scope === "all") {
    body =
      recent.state.status === "loading"
        ? loading
        : recent.state.status === "failed"
          ? failed
          : recent.state.reports.length === 0
            ? empty("아직 올라온 후기가 없어요")
            : placedList(recent.state, recent.loadMore)
  } else if (spot) {
    const here =
      spot.status === "loading" ? (
        loading
      ) : spot.status === "failed" ? (
        failed
      ) : rows.length === 0 ? (
        empty("첫 후기를 남겨 보세요", nearbyRows !== null)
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
              onRemove={() => remove(report)}
            />,
          ])}
          {gapAt < 0 ? gap : null}
        </ul>
      )
    // 근처에 다른 후기가 없으면 나누지 않고 이 장소의 후기만 둔다
    body = nearbyRows ? (
      <>
        <section className="review-sec" aria-label="이 장소의 후기">
          <h3 className="review-sec-title">이 장소</h3>
          {here}
        </section>
        <section className="review-sec" aria-label="근처의 다른 후기">
          <h3 className="review-sec-title">{`근처 ${radius}km`}</h3>
          {placedList(nearbyRows, nearby.loadMore)}
        </section>
      </>
    ) : (
      here
    )
  } else {
    body =
      nearby.state.status === "loading"
        ? loading
        : nearby.state.status === "failed"
          ? failed
          : nearby.state.reports.length === 0
            ? empty("이 근처 첫 후기를 남겨 보세요")
            : placedList(nearby.state, nearby.loadMore)
  }

  return (
    <div
      className="reviews-back"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="reviews" role="dialog" aria-modal="true" aria-label={`${target.name} 후기`}>
        <header className="reviews-head">
          <button ref={backRef} type="button" className="reviews-x" aria-label="닫기" onClick={onClose}>
            <ChevronIcon />
          </button>
          <div className="reviews-title">
            <h2>{scope === "all" ? "전국 후기" : target.name}</h2>
            {scope === "all" ? null : spot ? (
              total ? <small>후기 {total}개</small> : null
            ) : (
              <small>{`반경 ${radius}km`}</small>
            )}
          </div>
        </header>
        <div className="reviews-scope seg" role="group" aria-label="후기 범위">
          <button type="button" aria-pressed={scope === "near"} onClick={() => setScope("near")}>
            이 근처
          </button>
          <button type="button" aria-pressed={scope === "all"} onClick={() => setScope("all")}>
            전국
          </button>
        </div>
        <div className="reviews-body">{body}</div>
        <footer className="reviews-foot">
          <button type="button" className="btn primary" onClick={onWrite}>
            후기 남기기
          </button>
        </footer>
      </section>
    </div>
  )
}
