/**
 * 이번 주말(`/weekend`)과 그 카드 그림(`/og/weekend`). 다가오는 금요일과 토요일 밤에 별 보기 좋은 곳 세 곳씩이다.
 * 목요일마다 SNS에 올릴 것을 손으로 만들지 않으려고 만들었다(백엔드 이슈 #52).
 *
 * 순서는 첫 화면이 출발 위치를 모르는 사람에게 보여 주는 것과 같다. 기본 기준(맑은 시간 3시간, 새벽 2시 전)으로 출발지 없이
 * 매긴 서버의 순서이고, 가볼 만한 곳(별 둘 이상)만 올린다. 그런 곳이 없는 밤은 첫 화면이 쓰는 그 밤의 사정과 다음 좋은 밤을 적는다.
 */
import type { Metadata } from "next"
import { copula, loadNight, loadNightSummary, topic } from "./event-page"
import { buildNightView, emptyMessage, nightLevels } from "./facts"
import { nextGoodNight } from "./next-night"
import { SITE_NAME, tonightAt } from "./share-card"
import { spotPath } from "./share-url"
import { addDays, issuedAtText, nightDates, nightName, weekdayOf, windowText } from "./time"
import type { NightRecommendation, NightSummary, RecommendationLevel } from "./types"
import { isWorthGoing, levelText } from "./wording"

/** 한 밤에 올리는 곳의 수 */
export const WEEKEND_PLACES = 3

/**
 * 주말의 두 밤. 오늘 밤(`tonight`, 새벽 4시 전이면 전날)의 요일로 정한다.
 *
 * - 일요일부터 목요일: 다가오는 금요일과 토요일
 * - 금요일: 오늘 밤과 내일 밤
 * - 토요일: 오늘 밤과 다음 금요일. 토요일에 보는 사람에게 지난 금요일은 쓸모가 없고, 다음 토요일은 예보가 닿지 않는다(7일째가 금요일)
 *
 * 그래서 두 밤은 늘 오늘 밤부터 7일 안에 들고, 날짜순이다.
 */
export function weekendNights(tonight: string): [string, string] {
  const [y, m, d] = tonight.split("-").map(Number)
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  if (day === 6) return [tonight, addDays(tonight, 6)]
  const toFriday = (5 - day + 7) % 7
  return [addDays(tonight, toFriday), addDays(tonight, toFriday + 1)]
}

export interface WeekendPlace {
  href: string
  name: string
  level: RecommendationLevel
  /** "밤 9시 – 새벽 3시". 맑은 시간이 없으면 없다 */
  window?: string
}

export interface WeekendNight {
  date: string
  /** "오늘 밤", "내일 밤", "금요일 밤" */
  name: string
  /** "12월 18일 금요일 밤" */
  dateText: string
  places: WeekendPlace[]
  /** 가볼 만한 곳이 없는 밤의 사정. 추천을 불러오지 못했으면 "예보를 불러오지 못했어요"다 */
  empty: { title: string; detail: string } | null
  /** 그 밤의 추천을 불러오지 못했다 */
  missing: boolean
  /** 가볼 만한 곳이 없는 밤에만. 이번 주에서 그 뒤의 첫 좋은 밤 */
  next: { date: string; text: string } | { date: null; text: string } | null
}

export interface WeekendView {
  tonight: string
  nights: WeekendNight[]
  /** 두 밤의 추천 가운데 가장 최근에 나온 예보의 시각. "12/15 새벽 3시" */
  issuedAt: string | null
}

function dateText(date: string): string {
  const [, m, d] = date.split("-").map(Number)
  return `${m}월 ${d}일 ${weekdayOf(date)} 밤`
}

function latestIssuedAt(nights: ReadonlyArray<NightRecommendation | null>): string | null {
  let latest: string | null = null
  for (const night of nights) {
    for (const place of night?.places ?? []) {
      if (place.forecastIssuedAt && (!latest || Date.parse(place.forecastIssuedAt) > Date.parse(latest))) latest = place.forecastIssuedAt
    }
  }
  return latest ? issuedAtText(latest) : null
}

/**
 * 주말 두 밤의 화면 값. `recommendations`는 밤마다의 추천이고 받지 못한 밤은 null이다. 다음 좋은 밤은 첫 화면의 줄과 같이
 * 일곱 밤의 요약(`summary`)에서 고른다(`nextGoodNight`).
 */
export function weekendView(
  tonight: string,
  summary: NightSummary | null,
  recommendations: ReadonlyMap<string, NightRecommendation | null>,
  limit = WEEKEND_PLACES,
): WeekendView {
  const dates = weekendNights(tonight)
  const nights = dates.map((date): WeekendNight => {
    const recommendation = recommendations.get(date) ?? null
    const base = { date, name: nightName(date, tonight), dateText: dateText(date), missing: !recommendation }
    if (!recommendation) return { ...base, places: [], empty: emptyMessage("NO_FORECAST", null), next: null }
    const places = recommendation.places
      .filter((place) => isWorthGoing(place.level) && place.spotId !== undefined)
      .slice(0, limit)
      .map((place) => ({
        href: spotPath(place.spotId as number, date),
        name: place.name,
        level: place.level,
        ...(place.bestWindow ? { window: windowText(place.bestWindow) } : {}),
      }))
    if (places.length > 0) return { ...base, places, empty: null, next: null }
    const view = buildNightView(recommendation)
    const kind = view.empty ?? "POOR"
    const lookAhead = kind === "CLOUDY" || kind === "POOR"
    const next = lookAhead ? nextGoodNight(nightDates(tonight), date, nightLevels(summary, recommendation)) : null
    return {
      ...base,
      places,
      empty: emptyMessage(kind, null),
      next:
        next?.kind === "found"
          ? { date: next.date, text: `${topic(nightName(next.date, tonight))} ${levelText(next.level)}` }
          : next?.kind === "none"
            ? { date: null, text: "앞으로 7일 동안은 별 보기 좋은 밤이 없어요." }
            : null,
    }
  })
  return { tonight, nights, issuedAt: latestIssuedAt(dates.map((date) => recommendations.get(date) ?? null)) }
}

/** "12월 18일 금요일과 19일 토요일 밤". 달이 바뀌면 뒤에도 달을 적는다 */
export function weekendRangeText(dates: readonly [string, string] | readonly string[]): string {
  const [a, b] = dates
  const [, am, ad] = a.split("-").map(Number)
  const [, bm, bd] = b.split("-").map(Number)
  const first = `${am}월 ${ad}일 ${weekdayOf(a)}`
  return `${first}${hasFinalLast(first) ? "과" : "와"} ${bm === am ? "" : `${bm}월 `}${bd}일 ${weekdayOf(b)} 밤`
}

function hasFinalLast(word: string): boolean {
  const last = word.charCodeAt(word.length - 1)
  return last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 !== 0
}

/** 이번 주말의 제목. 사람들이 찾는 말("이번 주말 별 보기")에 맞추고 두 밤의 날짜를 붙인다 */
export function weekendTitle(view: WeekendView): string {
  return `이번 주말 별 보기 좋은 곳: ${weekendRangeText(view.nights.map((night) => night.date))} | ${SITE_NAME}`
}

/** 이 길이를 넘으면 뒤 문장을 붙이지 않는다 */
const DESCRIPTION_MAX = 160

/** 이번 주말의 설명. 밤마다 별 보기 좋은 곳이나 그 밤의 사정을 적는다. 모두 본문에 있는 말이다 */
export function weekendDescription(view: WeekendView): string {
  const sentences = view.nights.map((night) => {
    if (night.places.length > 0) {
      return `${night.name}에 별 보기 좋은 곳은 ${copula(night.places.map((place) => place.name).join(", "))}`
    }
    return `${topic(night.name)} ${night.empty?.title ?? ""}`.trim()
  })
  let description = ""
  for (const sentence of sentences) {
    const next = description ? `${description} ${sentence}.` : `${sentence}.`
    if (next.length > DESCRIPTION_MAX) break
    description = next
  }
  return description || "이번 주말 별 보기 좋은 곳을 알려 드려요."
}

export function weekendMetadata(view: WeekendView): Metadata {
  const title = weekendTitle(view)
  const ogTitle = title.replace(` | ${SITE_NAME}`, "")
  const description = weekendDescription(view)
  const images = [{ url: "/og/weekend", width: 1200, height: 630, alt: ogTitle, type: "image/png" }]
  return {
    title,
    description,
    alternates: { canonical: "/weekend" },
    openGraph: { title: ogTitle, description, url: "/weekend", siteName: SITE_NAME, type: "website", locale: "ko_KR", images },
    twitter: { card: "summary_large_image", title: ogTitle, description, images },
  }
}

/**
 * 이번 주말의 값을 서버에서 받는다. 오늘 밤은 일곱 밤의 요약이 주는 날짜(서버가 정한 오늘 밤)이고, 요약을 받지 못하면 서버
 * 시계로 정한다(`tonightAt`, 같은 새벽 4시 기준). 무엇을 받지 못해도 던지지 않는다.
 */
export async function loadWeekend(now: Date = new Date()): Promise<WeekendView> {
  const summary = await loadNightSummary()
  const tonight = summary?.startDate ?? tonightAt(now)
  const dates = weekendNights(tonight)
  const nights = await Promise.all(dates.map((date) => loadNight(date)))
  return weekendView(tonight, summary, new Map(dates.map((date, index) => [date, nights[index]])))
}
