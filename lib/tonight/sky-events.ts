/**
 * 은하수가 보이는 시간과 천문 현상(유성우, 월식). 날씨와 상관없이 해, 달, 별의 위치로 정해지는 값이고 모두 서버가 준다.
 * 응답의 모양은 백엔드 저장소의 docs/API.md "은하수와 천문 현상", "다가오는 천문 현상"에 있다.
 */
import { koreanTime } from "./moon"
import { daysBetween } from "./time"
import type { NightMoon } from "./types"

const EVENTS_PATH = "/api/v1/recommendations/events"

/** 시간 구간. 한국 시간 ISO 문자열이고 분 단위다 */
export interface SkySpan {
  start: string
  end: string
}

/** 은하수 중심이 보이는 시간. 하늘이 완전히 어둡고(태양 -18° 아래) 중심이 고도 10° 위에 있는 동안이다 */
export interface MilkyWay {
  /** 시간순이고 하나 이상이다 */
  visible: SkySpan[]
  /** `visible` 가운데 달이 없는 동안. 달이 내내 떠 있으면 비어 있다 */
  moonless: SkySpan[]
}

export type SkyEventType = "METEOR_SHOWER" | "LUNAR_ECLIPSE"

export interface SkyEvent {
  id: string
  type: SkyEventType
  name: string
  /** 유성우는 극대 예상 시각, 월식은 가장 깊이 가려지는 시각 */
  peak: string
  /** 유성우만. 이상적인 하늘에서 한 시간에 보일 유성의 수(IMO). 실제로는 훨씬 적다 */
  zhr?: number
  /** 자리를 아는 응답에만. 유성우는 복사점이 떠 있는 어두운 동안, 월식은 월식 가운데 달이 떠 있는 동안 */
  visible?: SkySpan[]
  /** 자리를 아는 응답의 유성우에만. `visible` 가운데 달이 없는 동안 */
  moonless?: SkySpan[]
}

export interface UpcomingEvent {
  /** 보라고 권하는 밤이 시작하는 날짜 */
  night: string
  /** 그 밤이 예보가 닿는 7일 안인지. 참이면 그 밤의 추천을 열 수 있다 */
  withinForecast: boolean
  event: SkyEvent
  /** 자리를 보내 물었을 때만. 그 자리에서 본 그 밤의 달 */
  moon?: NightMoon
  /** 값을 옮겨 온 자료. 천문연 발표 전에 IMO 달력만으로 실은 현상은 "잠정"으로 시작한다 */
  source?: string
}

/** 다가오는 현상의 응답. `startDate`는 서버가 정한 오늘 밤이다(새벽 4시 전이면 전날) */
export interface UpcomingEvents {
  startDate: string
  events: UpcomingEvent[]
}

/**
 * 자리를 모를 때 현상의 시각을 계산하는 곳. 달빛 달력이 장소도 출발지도 없을 때 쓰는 자리와 같다. 국내에서는 어디서 보든
 * 그믐이 드는 날은 같고 시각만 수십 분 안에서 달라진다.
 */
export const KOREA_MIDDLE = { lat: 36.5, lon: 127.8, name: "남한 가운데쯤" } as const

/**
 * 은하수가 보이지 않는 하늘의 밝기. 하늘 밝기(ALR)가 이보다 밝으면 은하수 줄을 숨긴다. 시간만 알려 주면 거짓말이 된다.
 * 하늘 등급의 교외 하늘 경계와 같은 값이다(Duriscoe et al. 2018 표 3, lib/tonight/sky.ts).
 */
export const MILKY_WAY_LOST_SKY = 10

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isSpan(value: unknown): value is SkySpan {
  return isRecord(value) && typeof value.start === "string" && typeof value.end === "string"
}

function spans(value: unknown): SkySpan[] {
  return Array.isArray(value) ? value.filter(isSpan).map(({ start, end }) => ({ start, end })) : []
}

/** 응답의 `milkyWay`에서 모양이 맞는 것만 받는다. 보이는 구간이 없으면 없는 것으로 본다 */
export function knownMilkyWay(value: unknown): MilkyWay | undefined {
  if (!isRecord(value)) return undefined
  const visible = spans(value.visible)
  if (visible.length === 0) return undefined
  return { visible, moonless: spans(value.moonless) }
}

const EVENT_TYPES: readonly string[] = ["METEOR_SHOWER", "LUNAR_ECLIPSE"]

function knownEvent(value: unknown): SkyEvent | null {
  if (!isRecord(value)) return null
  const { id, type, name, peak } = value
  if (typeof id !== "string" || typeof name !== "string" || typeof peak !== "string") return null
  if (typeof type !== "string" || !EVENT_TYPES.includes(type)) return null
  const event: SkyEvent = { id, type: type as SkyEventType, name, peak }
  if (typeof value.zhr === "number" && Number.isFinite(value.zhr)) event.zhr = value.zhr
  if (Array.isArray(value.visible)) event.visible = spans(value.visible)
  if (Array.isArray(value.moonless)) event.moonless = spans(value.moonless)
  return event
}

/** 응답의 `events`에서 모양이 맞는 현상만 받는다. 모르는 종류는 버린다 */
export function knownEvents(value: unknown): SkyEvent[] {
  if (!Array.isArray(value)) return []
  return value.map(knownEvent).filter((event): event is SkyEvent => event !== null)
}

export function eventsUrl(position?: { lat: number; lon: number } | null): string {
  if (!position) return EVENTS_PATH
  return `${EVENTS_PATH}?lat=${position.lat.toFixed(5)}&lon=${position.lon.toFixed(5)}`
}

function knownMoon(value: unknown): NightMoon | undefined {
  if (!isRecord(value) || typeof value.illuminatedFraction !== "number" || typeof value.waxing !== "boolean") return undefined
  const moon: NightMoon = { illuminatedFraction: value.illuminatedFraction, waxing: value.waxing }
  if (typeof value.rise === "string") moon.rise = value.rise
  if (typeof value.set === "string") moon.set = value.set
  return moon
}

/** 공통 응답 봉투에서 오늘 밤과 다가오는 현상을 꺼낸다. 모양이 맞지 않는 항목은 버린다 */
export function unwrapEventList(body: unknown): UpcomingEvents {
  if (
    !isRecord(body) ||
    body.success !== true ||
    !isRecord(body.data) ||
    typeof body.data.startDate !== "string" ||
    !Array.isArray(body.data.events)
  ) {
    throw new Error("천문 현상 응답의 형식이 올바르지 않습니다.")
  }
  const events: UpcomingEvent[] = []
  for (const item of body.data.events) {
    if (!isRecord(item) || typeof item.night !== "string") continue
    const event = knownEvent(item.event)
    if (!event) continue
    const upcoming: UpcomingEvent = { night: item.night, withinForecast: item.withinForecast === true, event }
    const moon = knownMoon(item.moon)
    if (moon) upcoming.moon = moon
    if (typeof item.source === "string" && item.source.trim()) upcoming.source = item.source.trim()
    events.push(upcoming)
  }
  return { startDate: body.data.startDate, events }
}

/** 공통 응답 봉투에서 다가오는 현상을 꺼낸다. 모양이 맞지 않는 항목은 버린다 */
export function unwrapEvents(body: unknown): UpcomingEvent[] {
  if (!isRecord(body) || body.success !== true || !isRecord(body.data) || !Array.isArray(body.data.events)) {
    throw new Error("천문 현상 응답의 형식이 올바르지 않습니다.")
  }
  return unwrapEventList({ ...body, data: { startDate: "", ...body.data } }).events
}

/** 현상 페이지의 주소 */
export function eventPath(id: string): string {
  return `/events/${encodeURIComponent(id)}`
}

/** 다가오는 현상을 받는다. 예보를 보지 않는 가벼운 요청이다 */
export async function fetchEvents(position: { lat: number; lon: number } | null, signal?: AbortSignal): Promise<UpcomingEvent[]> {
  let response: Response
  try {
    response = await fetch(eventsUrl(position), { headers: { Accept: "application/json" }, signal })
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error
    throw new Error("서버에 연결하지 못했습니다.")
  }
  if (!response.ok) throw new Error(`요청이 실패했습니다 (${response.status}).`)
  return unwrapEvents(await response.json())
}

/** 정책: 목록 화면에 미리 알리는 범위. 두 주면 갈 곳과 날을 정하기에 넉넉하고, 그보다 멀면 날씨를 알 수 없다 */
export const NOTICE_DAYS = 14

/** 오늘 밤부터 두 주 안의 첫 현상. 없으면 null */
export function nextNotice(events: readonly UpcomingEvent[], tonight: string): UpcomingEvent | null {
  return (
    events.find((item) => {
      const diff = daysBetween(tonight, item.night)
      return diff >= 0 && diff < NOTICE_DAYS
    }) ?? null
  )
}

/** "12월 14일 밤" */
export function eventNightName(date: string): string {
  const [, m, d] = date.split("-").map(Number)
  return `${m}월 ${d}일 밤`
}

/** "이상적인 하늘에서 시간당 150개". ZHR을 그대로 옮기고, 실제로 그만큼 보인다고 말하지 않는다 */
export function zhrText(zhr: number | undefined): string {
  return zhr === undefined ? "" : `이상적인 하늘에서 시간당 ${zhr}개`
}

function spanText(span: SkySpan): string {
  return `${koreanTime(span.start)} – ${koreanTime(span.end)}`
}

export interface Fact {
  title: string
  detail: string
}

/**
 * 장소 카드의 은하수 줄. 하늘이 밝아 은하수가 보이지 않는 곳이면 null이다.
 *
 * @param nextDate 은하수 중심이 다시 보이기 시작하는 밤. 그 밤에 뜨지 않을 때 "언제부터"를 적는다
 */
export function milkyWayFact(
  place: { skyBrightness?: number; milkyWay?: MilkyWay },
  nextDate?: string | null,
): Fact | null {
  if (place.skyBrightness !== undefined && place.skyBrightness >= MILKY_WAY_LOST_SKY) return null
  const milkyWay = place.milkyWay
  if (!milkyWay) {
    return {
      title: "은하수 철이 아니에요",
      detail: nextDate ? `${eventNightName(nextDate)}부터 다시 떠요` : "이 철에는 밤에 뜨지 않아요",
    }
  }
  const visible = milkyWay.visible
  const whole = { start: visible[0].start, end: visible[visible.length - 1].end }
  const moonless = milkyWay.moonless
  if (moonless.length === 0) return { title: "은하수 보여요", detail: `${spanText(whole)}, 달과 함께` }
  const sameAsVisible =
    moonless.length === visible.length && moonless.every((span, index) => span.start === visible[index].start && span.end === visible[index].end)
  if (sameAsVisible) return { title: "은하수 보여요", detail: spanText(whole) }
  return { title: "은하수 보여요", detail: `달 없이는 ${spanText(moonless[0])}` }
}

/** 장소 카드의 현상 줄. 그 자리에서 언제 보이는지 적는다 */
export function eventFact(event: SkyEvent): Fact {
  const visible = event.visible ?? []
  if (event.type === "LUNAR_ECLIPSE") {
    return {
      title: event.name,
      detail: visible.length > 0 ? `${spanText(visible[0])} 보여요` : "여기서는 달이 진 뒤라 안 보여요",
    }
  }
  if (visible.length === 0) return { title: event.name, detail: "여기서는 유성이 나오는 쪽이 낮아요" }
  const radiant = `${koreanTime(visible[0].start)}부터 떠요`
  const moonless = event.moonless ?? []
  if (moonless.length === 0) return { title: event.name, detail: `${radiant}, 달과 함께` }
  if (moonless[0].start === visible[0].start) return { title: event.name, detail: radiant }
  return { title: event.name, detail: `${radiant}, 달 지는 ${koreanTime(moonless[0].start)}부터 더 잘 보여요` }
}

/** 날짜 칸 같은 데에 붙일 그 밤의 현상 이름들. 현상이 없는 밤은 들어 있지 않다 */
export function eventNames(nights: ReadonlyArray<{ date: string; events?: readonly SkyEvent[] }>): Map<string, string[]> {
  const map = new Map<string, string[]>()
  for (const night of nights) {
    if (night.events && night.events.length > 0) map.set(night.date, night.events.map((event) => event.name))
  }
  return map
}
