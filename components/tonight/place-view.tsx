"use client"

import { useMemo, type ReactNode } from "react"
import { eventNames, MILKY_WAY_LOST_SKY } from "@/lib/tonight/sky-events"
import { nightName } from "@/lib/tonight/time"
import type { NightPlace, NightQuery, RecommendationLevel } from "@/lib/tonight/types"
import { useMilkyWayNext } from "@/lib/tonight/use-sky-events"
import { useWeek } from "@/lib/tonight/use-week"
import { placeOnNight } from "@/lib/tonight/week"
import { HeroCard } from "./hero-card"
import { MoonIcon } from "./icons"
import { NightPicker } from "./night-picker"
import { ShareButton } from "./share-button"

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
  onOpenGuide?: () => void
  /**
   * 보여 줄 밤. 고른 밤은 앱이 들고 있다. 지도(넓은 화면의 옆 칸, 좁은 화면의 지도 탭)도 같은 밤의 구름을 그려야 해서,
   * 장소 화면 안에 따로 두면 둘이 어긋난다
   */
  date: string
  /** 날짜 칸으로 밤을 고를 때 */
  onDateChange: (date: string) => void
  /** 북마크와 공유 아래에 놓는 후기 카드. 명소에만 있다 */
  reports?: ReactNode
}

/**
 * 장소 하나의 화면. 첫 화면은 그 밤의 1위 장소이고, 목록에서 다른 곳을 누르면 그 자리에서 장소만 바뀐다.
 * 위의 날짜 칸은 이 장소의 일곱 밤이고, 날짜를 눌러도 장소는 그대로다. 후보 목록의 밤은 목록 위의 같은 모양 날짜 칸으로
 * 고르므로, 두 줄은 각자 위의 제목("○○의 이번 주", "○요일 밤 후보")으로 구분한다.
 * 고른 밤의 값은 이 장소의 이번 주 응답에서 가져온다. 처음 고른 밤은 목록에서 받은 값을 그대로 쓴다.
 */
export function PlaceView({ place, placeDate, date, dates, criteria, save, onOpenMoon, onOpenGuide, onDateChange, reports }: PlaceViewProps) {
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

  return (
    <div className="place-view">
      {/* 옆 칸의 "그 밤 후보" 제목과 같은 모양으로, 아래 날짜 줄이 이 장소의 일곱 밤이라는 것을 이름으로 알린다 */}
      <div className="sec-title">
        <h2>{place.name}의 이번 주</h2>
        {onOpenMoon ? (
          <button type="button" className="sec-link" onClick={onOpenMoon}>
            <MoonIcon />
            월령 달력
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
          onOpenGuide={onOpenGuide}
          milkyWayNext={milkyWayNext}
        />
      ) : (
        <p className="calm">
          {week.status === "error"
            ? "이 밤의 예보를 받지 못했어요."
            : week.status === "ready"
              ? "이 밤은 예보가 아직 닿지 않아요."
              : "이 밤의 하늘을 살펴보는 중이에요."}
        </p>
      )}
      {/* 북마크와 공유는 한 줄에 두고, 그 아래에 폭을 다 쓰는 후기 카드를 둔다 */}
      <div className="place-actions">
        {save}
        <ShareButton place={place} date={date} nightLabel={nightName(date, tonight)} />
      </div>
      {reports}
    </div>
  )
}
