"use client"

import { useMemo, useState, type ReactNode } from "react"
import type { GalleryItem } from "@/lib/tonight/photo-summary"
import { eventNames, MILKY_WAY_LOST_SKY } from "@/lib/tonight/sky-events"
import { forecastConfidence } from "@/lib/tonight/forecast-confidence"
import { nightName } from "@/lib/tonight/time"
import type { NightPlace, NightQuery, RecommendationLevel } from "@/lib/tonight/types"
import { usePhotoSummary } from "@/lib/tonight/use-photo-summary"
import type { SpotReport } from "@/lib/tonight/reports"
import { usePlaceReports } from "@/lib/tonight/use-place-reports"
import { rankHint } from "@/lib/tonight/rank-hint"
import { useMilkyWayNext } from "@/lib/tonight/use-sky-events"
import { useWeek } from "@/lib/tonight/use-week"
import { placeOnNight } from "@/lib/tonight/week"
import { HeroCard, type CardTab } from "./hero-card"
import { MoonIcon } from "./icons"
import { NightPicker } from "./night-picker"
import { PlacePhotos } from "./place-photos"
import { ShareButton } from "./share-button"
import { PlaceReviewCard } from "./spot-reports"

/** 장소 화면의 후기 카드와 사진·후기 탭이 부르는 것 */
export interface PlaceReviews {
  /** 후기를 남기거나 고치거나 지우면 늘린다. 다시 받는다 */
  revision: number
  /** 오늘 밤의 날짜. 후기의 날짜를 "어젯밤"처럼 부르는 기준이다 */
  tonight: string
  /** 후기 화면을 연다 */
  onOpenAll: () => void
  onWrite: () => void
  onOpenMedia: (items: GalleryItem[], index: number) => void
  onOpenProfile: (memberId: number) => void
  /** 사진·후기 탭의 내 후기를 고친다. 그 밤으로 후기 시트를 연다 */
  onEdit: (report: SpotReport) => void
  /** 사진·후기 탭의 내 후기를 지웠거나 지우지 못했을 때. 문구는 앱이 알린다 */
  onRemoved: (ok: boolean) => void
}

interface PlaceViewProps {
  /** 목록이나 지도에서 고른 장소. `placeDate` 밤의 값이 들어 있다 */
  place: NightPlace
  /** `place`가 담고 있는 밤의 날짜. 처음에는 이 밤을 보여 준다 */
  placeDate: string
  /** 오늘 밤부터 7일 */
  dates: readonly string[]
  criteria: Pick<NightQuery, "minClearHours" | "preferBefore">
  /** 북마크 버튼. 카드 아래 공유 버튼과 한 줄에 둔다 */
  save?: ReactNode
  /** 이 장소의 6주 달력을 연다. 이번 주 너머의 밤을 찾는 곳이라 이번 주 제목 옆과 카드의 달 칸에 둔다 */
  onOpenMoon?: () => void
  onOpenWhy?: (place: NightPlace) => void
  onOpenGuide?: () => void
  /**
   * 보여 줄 밤. 고른 밤은 앱이 들고 있다. 지도(넓은 화면의 옆 칸, 좁은 화면의 지도 탭)도 같은 밤의 구름을 그려야 해서,
   * 장소 화면 안에 따로 두면 둘이 어긋난다
   */
  date: string
  /** 날짜 칸으로 밤을 고를 때 */
  onDateChange: (date: string) => void
  /**
   * `placeDate` 밤의 후보 가운데 이 장소가 몇 번째인지. 목록에 없는 곳은 null이다.
   * 날짜 칸에서 다른 밤을 고르면 그 밤의 순위는 모르므로 적지 않는다
   */
  rank?: number | null
  /** 후기. 명소는 그 명소의 후기, 명소가 아닌 자리는 그 좌표 근처의 후기다. 북마크와 공유 아래의 카드와 사진·후기 탭에 쓴다 */
  reviews?: PlaceReviews
  /** 장소 카드에 관측 점수를 숫자로 보일지. 설정의 고급에서 켠다 */
  showScore?: boolean
  /** 좁은 화면에서 맨 위 한 줄 아래에 두는 그 밤 후보의 줄(`CandidateStrip`) */
  candidates?: ReactNode
  /**
   * 고른 밤에 이곳으로 가는 계획 버튼. 날짜 칸에서 고른 밤과 그 밤의 모습으로 그린다. 화면 아래 막대에 두고, 이것이 있으면
   * 강조색 바탕 버튼은 이것 하나다(길찾기와 후기 남기기는 보통 버튼으로 둔다)
   */
  planAction?: (place: NightPlace, date: string, evaluated: boolean, nightLabel: string) => ReactNode
}

/**
 * 장소 하나의 화면. 첫 화면은 그 밤의 1위 장소이고, 목록에서 다른 곳을 누르면 그 자리에서 장소만 바뀐다.
 * 위의 날짜 칸은 이 장소의 일곱 밤이고, 날짜를 눌러도 장소는 그대로다. 후보 목록의 밤은 목록 위의 같은 모양 날짜 칸으로
 * 고르므로, 두 줄은 각자 위의 제목("○○의 이번 주", "○요일 밤 후보")으로 구분한다.
 * 고른 밤의 값은 이 장소의 이번 주 응답에서 가져온다. 처음 고른 밤은 목록에서 받은 값을 그대로 쓴다.
 */
export function PlaceView({ place, placeDate, date, dates, criteria, save, onOpenMoon, onOpenWhy, onOpenGuide, onDateChange, rank = null, reviews, showScore = false, candidates = null, planAction }: PlaceViewProps) {
  const week = useWeek({ lat: place.latitude, lon: place.longitude }, criteria)
  const weekPlace = week.week?.places[0]
  const levels = useMemo(() => {
    const map = new Map<string, RecommendationLevel>()
    for (const night of weekPlace?.nights ?? []) map.set(night.date, night.level)
    // 이번 주를 받기 전에도 처음 고른 밤의 등급은 안다
    if (!map.has(placeDate)) map.set(placeDate, place.level)
    return map
  }, [weekPlace, placeDate, place.level])
  // 날짜 칸에 붙일 유성우와 월식. 이번 주를 받기 전에도 처음 고른 밤의 현상은 안다
  const events = useMemo(
    () => eventNames([...(weekPlace?.nights ?? []), ...(weekPlace?.nights.some((item) => item.date === placeDate) ? [] : [{ date: placeDate, events: place.events }])]),
    [weekPlace, placeDate, place.events],
  )
  const tonight = dates[0] ?? placeDate
  const night = date === placeDate ? null : weekPlace?.nights.find((item) => item.date === date)
  const shown = date === placeDate ? place : night && weekPlace ? placeOnNight(place, weekPlace, night) : null
  // 은하수가 뜨지 않는 밤에만 언제부터 다시 보이는지 묻는다. 하늘이 밝아 은하수 줄을 숨기는 곳에서는 묻지 않는다
  const asksNext = shown !== null && !shown.milkyWay && (shown.skyBrightness ?? 0) < MILKY_WAY_LOST_SKY
  const milkyWayNext = useMilkyWayNext(asksNext ? { lat: place.latitude, lon: place.longitude } : null)
  // 고른 탭은 밤을 바꿔도 남는다. 장소 화면은 장소마다 새로 그려지므로 다른 장소에서는 첫 탭부터다
  const [tab, setTab] = useState<CardTab>("tonight")
  const photos = usePhotoSummary(place.spotId)
  const reportState = usePlaceReports({ spotId: place.spotId, lat: place.latitude, lon: place.longitude }, reviews?.revision ?? 0)
  const photosTab =
    reviews && reportState.status !== "failed"
      ? {
          // 숫자는 붙이지 않는다. 맨 위 배지의 사진 수와 후기 수가 섞여 헷갈린다
          label: "사진·후기",
          content: (
            <PlacePhotos
              state={reportState}
              tonight={reviews.tonight}
              onOpenMedia={reviews.onOpenMedia}
              onWrite={reviews.onWrite}
              onOpenAll={reviews.onOpenAll}
              onOpenProfile={reviews.onOpenProfile}
              spotId={place.spotId}
              onEdit={reviews.onEdit}
              onRemoved={reviews.onRemoved}
              quietWrite={planAction !== undefined}
            />
          ),
        }
      : undefined

  return (
    <div className="place-view">
      {/* 첫 화면에 이 장소가 왜 떠 있는지. 그 밤 후보 가운데 몇 번째로 좋은 곳인지를 목록의 번호와 같은 순서로 적는다 */}
      {rank !== null && date === placeDate ? <p className="place-why">{rankHint(nightName(placeDate, tonight), rank, place.level)}</p> : null}
      {candidates}
      {/* 옆 칸의 "그 밤 후보" 제목과 같은 모양으로, 아래 날짜 줄이 이 장소의 일곱 밤이라는 것을 이름으로 알린다 */}
      <div className="sec-title">
        <h2>{place.name}의 앞으로 7일</h2>
        {onOpenMoon ? (
          <button type="button" className="sec-link" onClick={onOpenMoon}>
            <MoonIcon />
            달빛 달력
          </button>
        ) : null}
      </div>
      {dates.length > 0 ? (
        <NightPicker
          dates={dates}
          selected={date}
          onSelect={onDateChange}
          levels={levels}
          settled={week.status !== "loading"}
          events={events}
        />
      ) : null}
      {shown ? (
        <HeroCard
          key={`${place.latitude},${place.longitude},${date}`}
          place={shown}
          eyebrow={nightName(date, tonight)}
          nightLabel={nightName(date, tonight)}
          onOpenMoon={onOpenMoon}
          onOpenWhy={onOpenWhy}
          onOpenGuide={onOpenGuide}
          milkyWayNext={milkyWayNext}
          photos={photos}
          photosTab={photosTab}
          tab={tab}
          onTabChange={setTab}
          showScore={showScore}
          changeable={forecastConfidence(tonight, date) !== "high"}
          quietDirections={planAction !== undefined}
        />
      ) : (
        <p className="calm">
          {week.status === "error"
            ? "이날 밤의 예보를 불러오지 못했어요."
            : week.status === "ready"
              ? "이날 밤은 아직 예보가 없어요."
              : "이날 밤의 하늘을 살펴보는 중이에요."}
        </p>
      )}
      {/* 종, 북마크, 공유는 글자 없는 아이콘 한 줄로 두고, 그 아래에 가는 선 사이의 후기 줄을 둔다.
          사진·후기 탭을 열어 둔 동안에는 같은 후기가 위에 있으므로 후기 줄을 두지 않는다 */}
      <div className="place-actions">
        {save}
        <ShareButton place={place} date={date} nightLabel={nightName(date, tonight)} />
      </div>
      {reviews && !(tab === "photos" && photosTab) ? <PlaceReviewCard state={reportState} tonight={reviews.tonight} onOpen={reviews.onOpenAll} /> : null}
      {/* 장소 화면의 할 일은 이날 밤에 가기 하나라 화면 아래에 붙여 둔다. 맨 끝에 놓여서 끝까지 내리면 제자리로 돌아오고
          위의 내용을 가리지 않는다 */}
      {planAction ? <div className="plan-bar">{planAction(shown ?? place, date, shown !== null, nightName(date, tonight))}</div> : null}
    </div>
  )
}
