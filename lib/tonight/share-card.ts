/**
 * 공유 주소(`/s/...`, `/at/...`)의 페이지 제목과 미리보기 카드에 넣는 값. 서버에서 그 장소의 이번 주를 받아 만든다.
 *
 * 메신저는 한 번 받은 미리보기를 한동안 그대로 쓰므로 카드에 예보를 받은 시각을 적어 언제의 예보인지 스스로 말하게 한다.
 * 카드와 제목은 한 시간 동안 다시 만들지 않는다(같은 주소의 `/week`를 한 시간에 한 번만 부른다).
 * 예보를 받지 못했으면 장소 이름과 날짜만 담는다.
 */
import { unwrapAreaName } from "./geocode"
import { moonPhaseName } from "./moon"
import type { Entry } from "./share-url"
import { addDays, issuedAtText, weekdayOf, windowText } from "./time"
import type { RecommendationLevel } from "./types"
import { closedOn, entryDateOf, unwrapWeek, type WeekOutlook } from "./week"
import { levelText } from "./wording"

/** 카드와 제목을 다시 만들지 않는 시간(초) */
export const SHARE_REVALIDATE_SECONDS = 3600

export const SITE_NAME = "별볼일"
export const SITE_DESCRIPTION = "오늘 밤 별 보기 좋은 곳과 시간을 알려 드려요"

export interface ShareCard {
  /** 장소 이름. 모르면 null */
  name: string | null
  /** 밤이 시작하는 날짜(yyyy-MM-dd). 날짜도 모르면(예보를 받지 못하고 주소에도 날짜가 없으면) 오늘 밤을 서버 시계로 정한다 */
  date: string
  /** 예보를 받지 못했으면 아래 값이 모두 없다 */
  level?: RecommendationLevel
  levelText?: string
  /** "저녁 7시 – 새벽 2시". 맑은 시간이 없으면 없다 */
  window?: string
  moon?: { illuminatedFraction: number; waxing: boolean; name: string }
  /** "11/28 밤 9시" */
  issuedAt?: string
  /** 그 밤이 겨울 통제 기간이라 평가가 없다 */
  closed?: boolean
}

/** "11월 29일 일요일 밤" */
export function cardDateText(date: string): string {
  const [, m, d] = date.split("-").map(Number)
  return `${m}월 ${d}일 ${weekdayOf(date)} 밤`
}

/**
 * 서버 시계로 본 오늘 밤의 날짜. 백엔드처럼 새벽 4시 전에는 지난 저녁에 시작한 밤이다(한국 시간).
 * 예보를 받지 못했을 때만 쓴다. 받았으면 응답의 `startDate`를 쓴다.
 */
export function tonightAt(now: Date): string {
  const korea = new Date(now.getTime() + 9 * 3600_000)
  const date = korea.toISOString().slice(0, 10)
  return korea.getUTCHours() < 4 ? addDays(date, -1) : date
}

/** 이번 주 응답에서 카드에 넣을 밤을 고른다. 지난 밤이나 예보가 닿지 않는 밤이면 오늘 밤이다 */
export function shareCardOf(entry: Entry, outlook: WeekOutlook | null, fallbackName: string | null, now: Date): ShareCard {
  const place = outlook?.places[0]
  if (!outlook || !place) {
    return { name: fallbackName, date: entry.date ?? tonightAt(now) }
  }
  const date = entryDateOf(entry.date, outlook, place)
  const name = place.name ?? fallbackName
  const night = place.nights.find((item) => item.date === date)
  const closed = closedOn(place, date)
  if (!night) return { name, date, ...(closed ? { closed } : {}) }
  return {
    name,
    date,
    level: night.level,
    levelText: levelText(night.level),
    ...(night.bestWindow ? { window: windowText(night.bestWindow) } : {}),
    ...(night.moon
      ? { moon: { illuminatedFraction: night.moon.illuminatedFraction, waxing: night.moon.waxing, name: moonPhaseName(night.moon) } }
      : {}),
    ...(place.forecastIssuedAt ? { issuedAt: issuedAtText(place.forecastIssuedAt) } : {}),
  }
}

/** 페이지 제목과 설명. "강릉 안반데기 · 11월 29일 일요일 밤" */
export function shareMeta(card: ShareCard): { title: string; description: string } {
  const title = `${card.name ?? SITE_NAME} · ${cardDateText(card.date)}`
  if (card.closed) return { title, description: "이날 밤은 길이 막혀 있어요. 다른 밤을 살펴보세요." }
  if (!card.levelText) return { title, description: SITE_DESCRIPTION }
  const parts = [card.levelText, card.window ? `${card.window}에 맑아요` : null, card.moon?.name ?? null]
  return { title, description: `${parts.filter(Boolean).join(". ")}.` }
}

/** 서버에서 부르는 백엔드 주소. 브라우저와 달리 Next의 rewrite를 거치지 않고 백엔드를 바로 부른다 */
function apiBase(): string {
  return process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"
}

/**
 * 서버에서 백엔드의 JSON을 받는다. `revalidate`초 동안은 Next의 데이터 캐시가 답한다.
 * 같은 요청 안에서 주소와 옵션이 같은 요청은 한 번만 나간다(페이지 제목과 본문이 같은 `/week`를 함께 쓴다).
 */
export async function getServerJson(path: string, revalidate: number = SHARE_REVALIDATE_SECONDS, timeoutMs = 5000): Promise<unknown> {
  const response = await fetch(`${apiBase()}${path}`, {
    headers: { Accept: "application/json" },
    next: { revalidate },
    // 카드를 기다리는 메신저가 오래 걸리면 미리보기를 포기한다. 늦으면 이름과 날짜만 그린다
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!response.ok) throw new Error(`${path} ${response.status}`)
  return response.json()
}

/** 공유 주소의 카드 값을 받는다. 무엇을 받지 못해도 던지지 않고 아는 것만 담는다 */
export async function loadShareCard(entry: Entry, now: Date = new Date()): Promise<ShareCard> {
  // 기준(맑아야 할 시간, 이 시각 전)은 보내지 않아 기본 기준으로 매긴다. 보낸 사람이 기준을 바꿨다면 그가 본 등급과
  // 다를 수 있다. 주소를 누구에게나 같게 두고 카드를 함께 캐시하려는 선택이다(백엔드 docs/decisions.md 2026-11-29)
  const [outlook, area] = await Promise.all([
    entry.kind === "spot"
      ? loadSpotWeek(entry.spotId)
      : getServerJson(`/api/v1/recommendations/week?lat=${entry.lat.toFixed(5)}&lon=${entry.lon.toFixed(5)}`)
          .then(unwrapWeek)
          .catch(() => null),
    entry.kind === "at"
      ? getServerJson(`/api/v1/geocode/reverse?lat=${entry.lat.toFixed(3)}&lon=${entry.lon.toFixed(3)}`)
          .then(unwrapAreaName)
          .catch(() => null)
      : Promise.resolve(null),
  ])
  const fallbackName = entry.kind === "at" ? (area ? `${area} 근처` : `${entry.lat}, ${entry.lon}`) : null
  return shareCardOf(entry, outlook, fallbackName, now)
}

/** 명소 하나의 이번 주를 기본 기준으로 받는다. 받지 못하면 null이다. 카드와 명소 페이지의 본문이 함께 쓴다 */
export async function loadSpotWeek(spotId: number): Promise<WeekOutlook | null> {
  return getServerJson(`/api/v1/recommendations/week?spotId=${spotId}`)
    .then(unwrapWeek)
    .catch(() => null)
}
