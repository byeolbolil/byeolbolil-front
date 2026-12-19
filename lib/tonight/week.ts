/**
 * 한 장소의 이번 주 밤(`GET /api/v1/recommendations/week`, `/week/mine`).
 *
 * 밤 추천이 "그 밤에 어디가 좋은가"라면 이쪽은 "그 장소는 이번 주 언제가 좋은가"다. 밤 하나의 값은 밤 추천의
 * 장소 항목과 뜻이 같다. 응답의 모양은 백엔드 저장소의 docs/API.md "한 장소의 이번 주"에 있다.
 */
import { authApi } from "@/lib/api/auth"
import { authStore } from "@/lib/store/authStore"
import { knownSkyNight } from "./api"
import { knownNotes, knownSky } from "./clean"
import type { MilkyWay, SkyEvent } from "./sky-events"
import type { Coordinates } from "./settings"
import { daysBetween, weekdayOf } from "./time"
import type {
  ClosureNotice,
  ClearWindow,
  NightPlace,
  NightRecommendation,
  ForecastSource,
  NightHour,
  NightMoon,
  NightNote,
  NightPattern,
  NightQuery,
  RecommendationLevel,
  SkyClass,
  SkyGrade,
} from "./types"
import { levelStars } from "./wording"

const WEEK_PATH = "/api/v1/recommendations/week"

export interface WeekNight {
  /** 밤이 시작하는 날짜(yyyy-MM-dd) */
  date: string
  level: RecommendationLevel
  pattern: NightPattern
  notes: NightNote[]
  bestWindow?: ClearWindow
  moonBrightness: number
  moon?: NightMoon
  /** 은하수 중심이 보이는 시간. 그 밤에 뜨지 않으면 없다 */
  milkyWay?: MilkyWay
  /** 그 밤을 보라고 권하는 유성우와 월식, 이 장소에서 보이는 구간 */
  events?: SkyEvent[]
  hours: NightHour[]
}

export interface WeekPlace {
  /** 명소 ID로 물었으면 SPOT, 저장한 장소면 BOOKMARK. 좌표로 물은 위치에는 없다 */
  type?: "SPOT" | "BOOKMARK"
  /** SPOT이면 명소 ID, BOOKMARK면 북마크 ID. 좌표로 물은 위치에는 없다 */
  id?: number
  spotId?: number
  name?: string
  address?: string
  /** 명소 ID로 물었을 때 명소의 종류 */
  kind?: "OPEN_SITE" | "FACILITY"
  /** 명소 ID로 물었을 때 올겨울 길이 막히는 기간(둘 다 그날을 포함). 이 기간의 밤은 `nights`에 없다 */
  closedFrom?: string
  closedUntil?: string
  /** 올겨울 통제를 알린 공지. 예년 날짜로 잡은 통제 기간이면 없다 */
  closureNotice?: ClosureNotice
  latitude: number
  longitude: number
  /** 하늘 전체의 인공 불빛이 자연 밤하늘 밝기의 몇 배인지. 자료가 없는 곳에는 없다 */
  skyBrightness?: number
  skyClass?: SkyClass
  /** 남한 땅에서의 순위(1~100). 밤 추천과 같다 */
  skyRank?: number
  /** 하늘의 세 단계. 밤 추천과 같다 */
  skyGrade?: SkyGrade
  forecastSource?: ForecastSource
  forecastIssuedAt?: string
  /** 날짜순. 예보가 닿지 않는 밤은 빠져 있고, 예보를 받지 못한 장소는 비어 있다 */
  nights: WeekNight[]
}

export interface WeekOutlook {
  /** 오늘 밤의 날짜 */
  startDate: string
  /** 오늘 밤부터 7일 */
  dates: string[]
  places: WeekPlace[]
}

export class WeekApiError extends Error {
  constructor(
    /** HTTP 상태 코드. 네트워크 오류나 형식 오류는 0이다. */
    readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = "WeekApiError"
  }
}

type Criteria = Pick<NightQuery, "minClearHours" | "preferBefore">

function criteriaParams(criteria: Criteria): URLSearchParams {
  const params = new URLSearchParams()
  if (criteria.minClearHours !== undefined) params.set("minClearHours", String(criteria.minClearHours))
  if (criteria.preferBefore !== undefined) params.set("preferBefore", criteria.preferBefore)
  return params
}

/** 좌표 하나의 이번 주를 묻는 주소. 좌표는 소수 다섯째 자리(약 1m)까지만 보낸다 */
export function weekUrl(position: Coordinates, criteria: Criteria = {}): string {
  const params = new URLSearchParams({ lat: position.lat.toFixed(5), lon: position.lon.toFixed(5) })
  for (const [key, value] of criteriaParams(criteria)) params.set(key, value)
  return `${WEEK_PATH}?${params.toString()}`
}

/** 명소 하나의 이번 주를 묻는 주소. 좌표로 물을 때와 달리 명소에 계산해 둔 불빛과 겨울 통제가 들어간다 */
export function spotWeekUrl(spotId: number, criteria: Criteria = {}): string {
  const params = new URLSearchParams({ spotId: String(spotId) })
  for (const [key, value] of criteriaParams(criteria)) params.set(key, value)
  return `${WEEK_PATH}?${params.toString()}`
}

/** 저장한 장소 전부의 이번 주를 묻는 주소 */
export function myWeekUrl(criteria: Criteria = {}): string {
  const search = criteriaParams(criteria).toString()
  return search ? `${WEEK_PATH}/mine?${search}` : `${WEEK_PATH}/mine`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

/** 공통 응답 봉투에서 이번 주를 꺼낸다. 좌표가 없는 장소와 날짜가 없는 밤은 버린다 */
export function unwrapWeek(body: unknown): WeekOutlook {
  if (!isRecord(body) || body.success !== true || !isRecord(body.data)) {
    throw new WeekApiError(0, "이번 주 응답의 형식이 올바르지 않습니다.")
  }
  const data = body.data
  if (typeof data.startDate !== "string" || !Array.isArray(data.dates) || !Array.isArray(data.places)) {
    throw new WeekApiError(0, "이번 주 응답의 형식이 올바르지 않습니다.")
  }
  const places: WeekPlace[] = []
  for (const item of data.places) {
    if (!isRecord(item) || !isFiniteNumber(item.latitude) || !isFiniteNumber(item.longitude)) continue
    const nights = Array.isArray(item.nights)
      ? item.nights
          .filter(
            (night): night is WeekNight =>
              isRecord(night) && typeof night.date === "string" && typeof night.level === "string" && Array.isArray(night.hours),
          )
          .map((night) => {
            const { milkyWay: _milkyWay, events: _events, ...rest } = night
            return { ...rest, ...knownSkyNight(night as unknown as Record<string, unknown>), notes: knownNotes(night.notes) }
          })
      : []
    const {
      bortleClass: _bortleClass,
      skyBrightness: _skyBrightness,
      skyClass: _skyClass,
      skyRank: _skyRank,
      skyGrade: _skyGrade,
      ...rest
    } = item
    places.push({ ...(rest as unknown as WeekPlace), ...knownSky(item), nights })
  }
  return {
    startDate: data.startDate,
    dates: data.dates.filter((date): date is string => typeof date === "string"),
    places,
  }
}

async function getWeek(url: string, accessToken: string | null, signal?: AbortSignal): Promise<WeekOutlook> {
  const headers: Record<string, string> = { Accept: "application/json" }
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`
  let response: Response
  try {
    // 예보는 시간이 지나면 틀린 정보가 되므로 브라우저 캐시를 쓰지 않는다
    response = await fetch(url, { headers, signal, cache: "no-store" })
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error
    throw new WeekApiError(0, "서버에 연결하지 못했습니다.")
  }
  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    // 본문이 JSON이 아니면 아래에서 상태 코드로만 판단한다
  }
  if (!response.ok) {
    const message = isRecord(body) && typeof body.message === "string" ? body.message : `요청이 실패했습니다 (${response.status}).`
    throw new WeekApiError(response.status, message)
  }
  return unwrapWeek(body)
}

/** 좌표 하나의 이번 주. 로그인과 상관없다 */
export function fetchWeek(position: Coordinates, criteria: Criteria, signal?: AbortSignal): Promise<WeekOutlook> {
  return getWeek(weekUrl(position, criteria), null, signal)
}

/** 명소 하나의 이번 주. 없는 명소나 목록에서 뺀 명소면 404로 던진다 */
export function fetchSpotWeek(spotId: number, criteria: Criteria, signal?: AbortSignal): Promise<WeekOutlook> {
  return getWeek(spotWeekUrl(spotId, criteria), null, signal)
}

/**
 * 저장한 장소들의 이번 주. 토큰이 만료됐으면 한 번 재발급해서 다시 받는다.
 * 이 API는 깨진 토큰을 로그인하지 않은 요청으로 받아 빈 목록을 주므로, 부르기 전에 토큰이 있는지 본다.
 */
export async function fetchMyWeek(criteria: Criteria, signal?: AbortSignal): Promise<WeekOutlook> {
  let accessToken = authStore.getState().accessToken
  if (!accessToken) {
    try {
      accessToken = await authApi.reissue()
    } catch {
      throw new WeekApiError(401, "로그인이 필요합니다.")
    }
  }
  return getWeek(myWeekUrl(criteria), accessToken, signal)
}

/** 요일 칸에 적는 짧은 이름: "오늘", "내일", 그 뒤는 "금" */
export function dayLabel(date: string, tonight: string): string {
  const diff = daysBetween(tonight, date)
  if (diff === 0) return "오늘"
  if (diff === 1) return "내일"
  return weekdayOf(date).slice(0, 1)
}

/**
 * 이번 주에서 가장 좋은 밤. 등급이 높은 밤, 같으면 추천 시간이 긴 밤, 그래도 같으면 가까운 밤이다.
 * 별 보기 좋아요(별 2개)에 못 미치는 밤뿐이면 없다.
 */
export function bestNight(nights: readonly WeekNight[]): WeekNight | null {
  let best: WeekNight | null = null
  for (const night of nights) {
    if (levelStars(night.level) < 2) continue
    if (
      best === null ||
      levelStars(night.level) > levelStars(best.level) ||
      (levelStars(night.level) === levelStars(best.level) && (night.bestWindow?.hours ?? 0) > (best.bestWindow?.hours ?? 0))
    ) {
      best = night
    }
  }
  return best
}

/** 주간 요약 한 줄. "금요일 밤이 가장 좋아요", "오늘 밤이 가장 좋아요", "이번 주는 별 보기 어려워요" */
export function weekSummary(nights: readonly WeekNight[], tonight: string): string {
  if (nights.length === 0) return "예보를 불러오지 못했어요"
  const best = bestNight(nights)
  if (!best) return "앞으로 7일 동안은 별 보기 좋은 밤이 없어요"
  const good = nights.filter((night) => levelStars(night.level) >= 2).length
  const diff = daysBetween(tonight, best.date)
  const name = diff === 0 ? "오늘 밤" : diff === 1 ? "내일 밤" : `${weekdayOf(best.date)} 밤`
  return good > 1 ? `${name}이 가장 좋아요. 좋은 밤이 ${good}번 있어요` : `${name}이 가장 좋아요`
}

/**
 * 장소 화면에 넘길 값. 그 밤의 추천에 이 장소가 있으면(이동 시간 한도 안이면) 그 항목을 쓰고,
 * 없으면 이번 주 응답의 그 밤으로 만든다.
 */
export function nightPlaceOf(place: WeekPlace, night: NightRecommendation): NightPlace {
  const listed = night.places.find((item) => item.type === "BOOKMARK" && item.id === place.id)
  if (listed) return listed
  const weekNight = place.nights.find((item) => item.date === night.date)
  return {
    type: "BOOKMARK",
    id: place.id ?? 0,
    spotId: place.spotId,
    name: place.name ?? "북마크한 곳",
    address: place.address,
    latitude: place.latitude,
    longitude: place.longitude,
    skyBrightness: place.skyBrightness,
    skyClass: place.skyClass,
    skyRank: place.skyRank,
    skyGrade: place.skyGrade,
    level: weekNight?.level ?? "NO",
    pattern: weekNight?.pattern ?? "CLOUDY_ALL_NIGHT",
    notes: weekNight?.notes ?? [],
    bestWindow: weekNight?.bestWindow,
    moonBrightness: weekNight?.moonBrightness ?? 0,
    moon: weekNight?.moon,
    hours: weekNight?.hours ?? [],
    forecastSource: place.forecastSource ?? "OPEN_METEO",
    forecastIssuedAt: place.forecastIssuedAt,
  }
}

/**
 * 장소의 고정된 값(이름, 사진, 소개, 이동 시간)에 이번 주 응답의 다른 밤 값을 얹는다.
 * 장소 화면이 다른 밤을 보여 줄 때와, 북마크를 뺀 곳을 다른 밤의 지도에 그릴 때 쓴다.
 */
export function placeOnNight(place: NightPlace, weekPlace: WeekPlace, night: WeekNight): NightPlace {
  return {
    ...place,
    level: night.level,
    pattern: night.pattern,
    notes: night.notes,
    bestWindow: night.bestWindow,
    moonBrightness: night.moonBrightness,
    moon: night.moon,
    milkyWay: night.milkyWay,
    events: night.events,
    hours: night.hours,
    forecastSource: weekPlace.forecastSource ?? place.forecastSource,
    forecastIssuedAt: weekPlace.forecastIssuedAt,
  }
}

/** 그 밤이 이 장소의 겨울 통제 기간에 드는지. 기간의 처음과 끝 날을 모두 포함한다 */
export function closedOn(place: Pick<WeekPlace, "closedFrom" | "closedUntil">, date: string): boolean {
  return place.closedFrom !== undefined && place.closedUntil !== undefined && date >= place.closedFrom && date <= place.closedUntil
}

/** 통제가 끝나는 날. "4월 1일" */
export function closedUntilText(place: Pick<WeekPlace, "closedUntil">): string {
  return place.closedUntil ? monthDayText(place.closedUntil) : ""
}

/** `yyyy-MM-dd`를 "4월 1일"로 */
export function monthDayText(date: string): string {
  const [, m, d] = date.split("-").map(Number)
  return `${m}월 ${d}일`
}

/**
 * 주소의 날짜로 처음 열 밤. 그 밤의 평가가 있거나, 이번 주 안인데 길이 막혀 평가가 빠진 밤이면 그 밤이다.
 * 날짜가 없거나 지난 밤이거나 예보가 닿지 않는 밤이면 오늘 밤이다. 막힌 밤을 오늘 밤으로 바꾸면 보낸 사람이 고른
 * 밤과 다른 밤을 보여 주게 되므로 그 밤에 머물고, 화면과 카드가 길이 막혔다고 말한다.
 */
export function entryDateOf(date: string | null, outlook: Pick<WeekOutlook, "startDate" | "dates">, place: WeekPlace): string {
  if (date === null) return outlook.startDate
  if (place.nights.some((night) => night.date === date)) return date
  if (outlook.dates.includes(date) && closedOn(place, date)) return date
  return outlook.startDate
}

/**
 * 주소로 들어온 장소를 그 밤의 추천에서 찾지 못했을 때(이동 시간 한도 밖, 천문대 같은 체험 시설, 명소가 아닌 자리)
 * 장소 화면에 띄울 모습. 명소면 명소로, 그 밖의 자리는 저장하지 않은 곳(북마크할 수 있는 곳)으로 둔다.
 */
export function entryPlaceOf(place: WeekPlace, night: WeekNight, name: string): NightPlace {
  const spot = place.spotId !== undefined
  return placeOnNight(
    {
      type: "SPOT",
      // 저장하지 않은 자리는 명소 ID와 겹치지 않게 음수를 쓴다(place.ts의 unsavedPlace와 같다)
      id: spot ? place.spotId! : -1,
      ...(spot ? { spotId: place.spotId } : {}),
      name,
      address: place.address,
      latitude: place.latitude,
      longitude: place.longitude,
      skyBrightness: place.skyBrightness,
      skyClass: place.skyClass,
      skyRank: place.skyRank,
      level: night.level,
      pattern: night.pattern,
      notes: night.notes,
      moonBrightness: night.moonBrightness,
      forecastSource: place.forecastSource ?? "OPEN_METEO",
      hours: night.hours,
    },
    place,
    night,
  )
}
