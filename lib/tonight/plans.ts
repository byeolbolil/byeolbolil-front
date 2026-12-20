/**
 * 계획(어느 밤에 어디로 가기로 한 것)과 그 계획에 붙는 피드백. 응답의 모양은 백엔드 저장소의 docs/API.md "계획"에 있다.
 *
 * 계획의 `night`는 이번 주 응답(`/recommendations/week`)의 밤 하나와 모양이 같다. 그래서 그 밤을 장소 화면이 쓰는 모양으로
 * 옮겨 장소 카드(`HeroCard`)를 그대로 쓴다. 여기에는 HTTP를 두지 않는다(요청은 `lib/api/plans.ts`).
 */
import { knownSkyNight, unwrapNight } from "./api"
import { knownNotes, knownSky, type KnownSky } from "./clean"
import { koreanTime } from "./moon"
import { samePosition } from "./place"
import { straightKm } from "./spots"
import { addDays, koreanClock } from "./time"
import type { ClearWindow, NightPlace, RecommendationLevel } from "./types"
import type { WeekNight } from "./week"
import { hourSkyText, levelStars } from "./wording"

export type PlanStatus = "PLANNED" | "PAST"

export interface PlanPlace extends KnownSky {
  /** 명소면 SPOT, 그 밖의 좌표면 POINT */
  type: "SPOT" | "POINT"
  spotId?: number
  name: string
  latitude: number
  longitude: number
}

export interface PlanOrigin {
  latitude: number
  longitude: number
  name?: string
}

export type FeedbackReason = "CLOUD" | "SKY_BRIGHTNESS" | "NEARBY_LIGHT" | "ACCESS" | "OTHER"
export type MissedReason = "FORECAST" | "SCHEDULE" | "OTHER"

export interface PlanFeedback {
  went: boolean
  matched?: boolean
  reasons?: FeedbackReason[]
  missedReason?: MissedReason
  comment?: string
}

export interface Plan {
  id: number
  /** 밤이 시작하는 날짜(yyyy-MM-dd) */
  date: string
  status: PlanStatus
  place: PlanPlace
  origin?: PlanOrigin
  /** 출발지에서 직선거리로 어림한 이동 시간(분). 출발지가 없으면 없다 */
  travelMinutes?: number
  /** 추천 시간에 닿으려면 떠날 시각("HH:mm"). 출발지나 추천 시간이 없으면 없다 */
  departAt?: string
  /** 그 밤의 지금 평가. 예보가 닿지 않거나 받지 못했으면 없다 */
  night?: WeekNight
  /** 그 밤에 겨울 통제로 길이 막혔는지 */
  closed?: boolean
  /** 마지막으로 알림으로 알린 등급과 그 시각 */
  lastToldLevel?: RecommendationLevel
  lastToldAt?: string
  feedback?: PlanFeedback
}

export interface AlternativeNight {
  date: string
  level: RecommendationLevel
  bestWindow?: ClearWindow
}

export interface PlanAlternatives {
  /** 같은 곳의 다른 밤 */
  nights: AlternativeNight[]
  /** 같은 밤의 다른 곳. 밤 추천의 장소 항목과 모양이 같다 */
  places: NightPlace[]
}

export interface PlanDetail extends Plan {
  alternatives: PlanAlternatives
}

export interface PlanList {
  /** 다가오는 계획. 가까운 밤부터 */
  plans: Plan[]
  /** 다녀왔는지 물을 지난 계획 */
  feedbackDue: Plan[]
}

const LEVELS: readonly string[] = ["STRONG", "GOOD", "MAYBE", "NO"]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)
const isLevel = (value: unknown): value is RecommendationLevel => typeof value === "string" && LEVELS.includes(value)
const text = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value : undefined)

/** 공통 응답 봉투의 `data`. 봉투가 아니거나 실패면 null */
export function envelopeData(body: unknown): unknown {
  if (!isRecord(body) || body.success !== true) return null
  return body.data ?? null
}

function knownPlace(value: unknown): PlanPlace | null {
  if (!isRecord(value) || !isNumber(value.latitude) || !isNumber(value.longitude)) return null
  const spotId = isNumber(value.spotId) ? value.spotId : undefined
  return {
    type: value.type === "SPOT" || (value.type !== "POINT" && spotId !== undefined) ? "SPOT" : "POINT",
    ...(spotId !== undefined ? { spotId } : {}),
    name: text(value.name) ?? "고른 위치",
    latitude: value.latitude,
    longitude: value.longitude,
    // 하늘 밝기는 이번 주 응답의 장소와 같은 뜻이다. 값이 없으면 장소 카드가 모르는 하늘로 그린다
    ...knownSky(value),
  }
}

/** 이번 주 응답의 밤과 같이 거른다(week.ts `unwrapWeek`). 날짜, 등급, 시간 칸이 없으면 없는 밤이다 */
function knownNight(value: unknown): WeekNight | undefined {
  if (!isRecord(value) || typeof value.date !== "string" || !isLevel(value.level) || !Array.isArray(value.hours)) return undefined
  const { milkyWay: _milkyWay, events: _events, ...rest } = value
  return { ...(rest as unknown as WeekNight), ...knownSkyNight(value), notes: knownNotes(value.notes) }
}

const FEEDBACK_REASON_VALUES: readonly string[] = ["CLOUD", "SKY_BRIGHTNESS", "NEARBY_LIGHT", "ACCESS", "OTHER"]
const MISSED_REASON_VALUES: readonly string[] = ["FORECAST", "SCHEDULE", "OTHER"]

function knownFeedback(value: unknown): PlanFeedback | undefined {
  if (!isRecord(value) || typeof value.went !== "boolean") return undefined
  const feedback: PlanFeedback = { went: value.went }
  if (typeof value.matched === "boolean") feedback.matched = value.matched
  if (Array.isArray(value.reasons)) {
    feedback.reasons = value.reasons.filter((reason): reason is FeedbackReason => typeof reason === "string" && FEEDBACK_REASON_VALUES.includes(reason))
  }
  if (typeof value.missedReason === "string" && MISSED_REASON_VALUES.includes(value.missedReason)) {
    feedback.missedReason = value.missedReason as MissedReason
  }
  const comment = text(value.comment)
  if (comment) feedback.comment = comment
  return feedback
}

/** 계획 하나. 번호, 날짜, 장소가 없으면 받지 않는다 */
export function knownPlan(value: unknown): Plan | null {
  if (!isRecord(value) || !isNumber(value.id) || typeof value.date !== "string") return null
  const place = knownPlace(value.place)
  if (!place) return null
  const plan: Plan = { id: value.id, date: value.date, status: value.status === "PAST" ? "PAST" : "PLANNED", place }
  if (isRecord(value.origin) && isNumber(value.origin.latitude) && isNumber(value.origin.longitude)) {
    plan.origin = { latitude: value.origin.latitude, longitude: value.origin.longitude, ...(text(value.origin.name) ? { name: text(value.origin.name) } : {}) }
  }
  if (isNumber(value.travelMinutes)) plan.travelMinutes = value.travelMinutes
  if (typeof value.departAt === "string" && /^\d{1,2}:\d{2}/.test(value.departAt)) plan.departAt = value.departAt.slice(0, 5)
  const night = knownNight(value.night)
  if (night) plan.night = night
  if (value.closed === true) plan.closed = true
  if (isLevel(value.lastToldLevel)) plan.lastToldLevel = value.lastToldLevel
  if (typeof value.lastToldAt === "string") plan.lastToldAt = value.lastToldAt
  const feedback = knownFeedback(value.feedback)
  if (feedback) plan.feedback = feedback
  return plan
}

function plansOf(value: unknown): Plan[] {
  return Array.isArray(value) ? value.map(knownPlan).filter((plan): plan is Plan => plan !== null) : []
}

/** `GET /plans`. 가까운 밤부터 놓는다 */
export function unwrapPlanList(body: unknown): PlanList {
  const data = envelopeData(body)
  if (!isRecord(data)) throw new Error("계획 목록 응답의 형식이 올바르지 않습니다.")
  const byDate = (a: Plan, b: Plan) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id)
  return { plans: plansOf(data.plans).sort(byDate), feedbackDue: plansOf(data.feedbackDue).sort(byDate) }
}

/** `POST`, `PATCH /plans...`의 계획 하나 */
export function unwrapPlan(body: unknown): Plan {
  const plan = knownPlan(envelopeData(body))
  if (!plan) throw new Error("계획 응답의 형식이 올바르지 않습니다.")
  return plan
}

/** `GET /plans/{id}`. 다른 밤과 다른 곳을 함께 받는다. 다른 곳은 밤 추천의 장소처럼 거른다 */
export function unwrapPlanDetail(body: unknown): PlanDetail {
  const data = envelopeData(body)
  const plan = knownPlan(data)
  if (!plan || !isRecord(data)) throw new Error("계획 응답의 형식이 올바르지 않습니다.")
  const alternatives = isRecord(data.alternatives) ? data.alternatives : {}
  const nights = Array.isArray(alternatives.nights)
    ? alternatives.nights.flatMap((item): AlternativeNight[] => {
        if (!isRecord(item) || typeof item.date !== "string" || !isLevel(item.level)) return []
        const window = isRecord(item.bestWindow) && typeof item.bestWindow.start === "string" && typeof item.bestWindow.end === "string"
          ? (item.bestWindow as unknown as ClearWindow)
          : undefined
        return [{ date: item.date, level: item.level, ...(window ? { bestWindow: window } : {}) }]
      })
    : []
  const rawPlaces = Array.isArray(alternatives.places)
    ? alternatives.places.filter(
        (item) => isRecord(item) && isNumber(item.latitude) && isNumber(item.longitude) && typeof item.name === "string" && isLevel(item.level),
      )
    : []
  const places = unwrapNight({ success: true, data: { date: plan.date, criteria: {}, places: rawPlaces } }).places.map((place) => ({
    ...place,
    hours: Array.isArray(place.hours) ? place.hours : [],
  }))
  return { ...plan, alternatives: { nights, places: places.slice(0, 3) } }
}

/** 장소 화면에 떠 있는 곳과 밤의 계획. 명소는 명소 ID로, 그 밖의 곳은 좌표로 찾는다 */
export function planFor(
  plans: readonly Plan[],
  place: Pick<NightPlace, "spotId" | "latitude" | "longitude">,
  date: string,
): Plan | null {
  return (
    plans.find((plan) => {
      if (plan.date !== date) return false
      if (place.spotId !== undefined) return plan.place.spotId === place.spotId
      return plan.place.spotId === undefined && samePlace(plan.place, place)
    }) ?? null
  )
}

/**
 * 장소 화면 아래 막대에 계획한 밤을 적을 때 붙이는 한 줄. 떠날 시각을 알면 그 시각이고, 모르면(출발지나 추천 시간이 없으면) 없다.
 * 떠날 시각은 직선거리로 어림한 것이라 계획 화면처럼 "쯤"을 붙인다
 */
export function plannedDepartLine(plan: Pick<Plan, "departAt">): string | null {
  return plan.departAt ? `${koreanClock(plan.departAt)}쯤 떠나요` : null
}

/** 계획의 좌표는 서버가 다시 적은 값이라 소수 끝자리가 다를 수 있다. 10m 안이면 같은 곳이다 */
function samePlace(a: Pick<PlanPlace, "latitude" | "longitude">, b: Pick<NightPlace, "latitude" | "longitude">): boolean {
  return samePosition(a, b) || straightKm({ lat: a.latitude, lon: a.longitude }, { lat: b.latitude, lon: b.longitude }) < 0.01
}

/** 계획을 만드는 요청의 장소 부분. 명소는 ID만, 그 밖의 곳은 좌표와 이름을 보낸다 */
export function planPlaceBody(place: Pick<NightPlace, "spotId" | "latitude" | "longitude" | "name">): Record<string, unknown> {
  if (place.spotId !== undefined) return { spotId: place.spotId }
  return { latitude: roundTo(place.latitude, 5), longitude: roundTo(place.longitude, 5), name: place.name.slice(0, 100) }
}

const roundTo = (value: number, digits: number) => Number(value.toFixed(digits))

/** 계획의 밤을 장소 카드가 그리는 모양으로. 밤의 평가가 없으면 null이다 */
export function planNightPlace(plan: Pick<Plan, "place" | "night">): NightPlace | null {
  const night = plan.night
  if (!night) return null
  const place = plan.place
  return {
    type: "SPOT",
    // 명소가 아닌 곳은 명소 ID와 겹치지 않게 음수를 쓴다(place.ts의 unsavedPlace와 같다)
    id: place.spotId ?? -1,
    ...(place.spotId !== undefined ? { spotId: place.spotId } : {}),
    name: place.name,
    latitude: place.latitude,
    longitude: place.longitude,
    ...(place.skyBrightness !== undefined ? { skyBrightness: place.skyBrightness } : {}),
    ...(place.skyClass !== undefined ? { skyClass: place.skyClass } : {}),
    ...(place.skyRank !== undefined ? { skyRank: place.skyRank } : {}),
    ...(place.skyGrade !== undefined ? { skyGrade: place.skyGrade } : {}),
    level: night.level,
    pattern: night.pattern,
    notes: night.notes,
    bestWindow: night.bestWindow,
    moonBrightness: night.moonBrightness,
    moon: night.moon,
    milkyWay: night.milkyWay,
    events: night.events,
    hours: night.hours,
    forecastSource: "OPEN_METEO",
  }
}

const HOUR_MS = 3_600_000
const KST_OFFSET_MS = 9 * HOUR_MS

/** 지금 시각을 한국 시간 ISO 문자열로("2026-11-28T21:40:00+09:00"). 초는 버린다 */
export function kstIso(ms: number): string {
  return `${new Date(ms + KST_OFFSET_MS).toISOString().slice(0, 16)}:00+09:00`
}

/** 지금이 어느 밤인지. 서버처럼 한국 시간 새벽 4시 전은 전날 밤이다 */
export function tonightOf(ms: number): string {
  return new Date(ms + KST_OFFSET_MS - 4 * HOUR_MS).toISOString().slice(0, 10)
}

/**
 * 직선거리로 어림한 이동 시간(분). 서버의 추천이 쓰는 어림과 같은 값이다. 정책 값이고 근거 자료는 없다(백엔드
 * `TravelEstimator`: 도로 거리는 직선거리의 1.3배, 평균 시속 60km. 화면에서는 "추천 기준과 출처"의 이동 시간 항목이 같은 말을 한다).
 */
export function estimateTravelMinutes(from: { lat: number; lon: number }, to: { lat: number; lon: number }): number {
  const ROAD_DISTANCE_FACTOR = 1.3
  const AVERAGE_SPEED_KMH = 60
  return Math.round(((straightKm(from, to) * ROAD_DISTANCE_FACTOR) / AVERAGE_SPEED_KMH) * 60)
}

/** 계획한 출발 시각의 ISO 문자열. 정오 전의 시각은 다음 날 새벽이다 */
export function departIso(date: string, departAt: string): string {
  const [h, m] = departAt.split(":").map(Number)
  const day = h < 12 ? addDays(date, 1) : date
  return `${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+09:00`
}

/** 어떤 시각에 몇 분을 더한 한국 시간 ISO 문자열 */
export function plusMinutes(iso: string, minutes: number): string {
  return kstIso(Date.parse(iso) + minutes * 60_000)
}

export interface TimelineItem {
  /** 한국 시간 ISO 문자열 */
  time: string
  kind: "arrive" | "dark" | "light" | "clear" | "cloud" | "moonrise" | "moonset" | "milkyway" | "milkyway-end" | "event"
  title: string
  detail?: string
}

/**
 * 도착한 뒤에 일어나는 일을 시각 순서로. 도착 줄에는 그때의 하늘을 적고, 그 뒤로 어두워지고 밝아 오는 때, 맑아지고
 * 구름이 많아지는 때(어두운 시간 칸의 `clear`가 바뀌는 때), 달이 뜨고 지는 때, 은하수 중심이 보이는 때, 그 밤의 현상을 놓는다.
 * 값은 모두 서버가 준 그 밤의 값이고 새로 셈하지 않는다. 도착 시각을 모르면(null) 밤의 처음부터다.
 */
export function afterArrival(night: Pick<WeekNight, "hours" | "moon" | "milkyWay" | "events">, arrival: string | null): TimelineItem[] {
  const hours = night.hours
  if (hours.length === 0) return []
  const nightStart = Date.parse(hours[0].time)
  const nightEnd = Date.parse(hours[hours.length - 1].time) + HOUR_MS
  const from = arrival === null ? nightStart : Date.parse(arrival)
  const items: TimelineItem[] = []
  const add = (item: TimelineItem) => {
    const at = Date.parse(item.time)
    if (Number.isFinite(at) && at >= from && at <= nightEnd) items.push(item)
  }

  // 어두워지는 때와 밝아 오는 때. 어두운 칸이 끊겼다 이어지는 밤은 없으므로 처음과 끝만 본다
  const darkIndexes = hours.flatMap((hour, index) => (hour.dark ? [index] : []))
  if (darkIndexes.length > 0) {
    const first = darkIndexes[0]
    const last = darkIndexes[darkIndexes.length - 1]
    if (first > 0) add({ time: hours[first].time, kind: "dark", title: "하늘이 완전히 어두워져요" })
    add({ time: kstIso(Date.parse(hours[last].time) + HOUR_MS), kind: "light", title: "날이 밝아 와요" })
  }
  // 어두운 칸 사이에서 맑음이 바뀌는 때
  let previous: boolean | null = null
  for (const hour of hours) {
    if (!hour.dark) {
      previous = null
      continue
    }
    if (previous !== null && hour.clear !== previous) {
      add(hour.clear ? { time: hour.time, kind: "clear", title: "맑아져요" } : { time: hour.time, kind: "cloud", title: "구름이 많아져요" })
    }
    previous = hour.clear
  }
  if (night.moon?.rise) add({ time: night.moon.rise, kind: "moonrise", title: "달이 떠요" })
  if (night.moon?.set) add({ time: night.moon.set, kind: "moonset", title: "달이 져요" })
  for (const span of night.milkyWay?.visible ?? []) {
    add({ time: span.start, kind: "milkyway", title: "은하수 중심이 보이기 시작해요" })
    add({ time: span.end, kind: "milkyway-end", title: "은하수 중심이 낮아져 보이지 않아요" })
  }
  for (const event of night.events ?? []) {
    const visible = event.visible?.[0]
    if (event.type === "LUNAR_ECLIPSE") {
      if (visible) add({ time: visible.start, kind: "event", title: event.name, detail: "달이 가려지기 시작해요" })
      add({ time: event.peak, kind: "event", title: event.name, detail: "가장 깊이 가려지는 때예요" })
    } else {
      if (visible) add({ time: visible.start, kind: "event", title: event.name, detail: "유성이 나오는 쪽이 떠요" })
      add({ time: event.peak, kind: "event", title: event.name, detail: "유성이 가장 많이 떨어지는 때예요" })
    }
  }
  items.sort((a, b) => Date.parse(a.time) - Date.parse(b.time))

  if (arrival !== null) {
    // 도착할 때의 하늘. 그 시각이 든 칸을 읽는다. 밤의 칸 밖이면 적지 않는다
    const hour = hours.find((item) => Date.parse(item.time) <= from && from < Date.parse(item.time) + HOUR_MS)
    const beforeDark = hour ? !hour.dark && darkIndexes.length > 0 && hours.indexOf(hour) < darkIndexes[0] : false
    items.unshift({ time: arrival, kind: "arrive", title: "도착", ...(hour ? { detail: hourSkyText(hour, beforeDark) } : {}) })
  }
  return items
}

/** 시각 줄의 시각. "밤 10시 20분" */
export function timelineTime(item: Pick<TimelineItem, "time">): string {
  return koreanTime(item.time)
}

/**
 * 다른 밤이나 다른 곳을 보여 줄지. 예보가 없거나 길이 막혔거나, 가장 좋은 등급(별 셋)이 아니거나, 마지막으로 알린 등급보다
 * 나빠졌을 때다. 보여 줄 것이 없으면 false다.
 */
export function offersAlternatives(plan: Pick<PlanDetail, "night" | "closed" | "lastToldLevel" | "alternatives">): boolean {
  if (plan.alternatives.nights.length === 0 && plan.alternatives.places.length === 0) return false
  if (!plan.night || plan.closed) return true
  if (plan.lastToldLevel && levelStars(plan.night.level) < levelStars(plan.lastToldLevel)) return true
  return plan.night.level !== "STRONG"
}

/** 계획이 더 나빠졌는지. 마지막으로 알린 등급보다 지금 등급이 낮을 때다 */
export function gotWorse(plan: Pick<Plan, "night" | "lastToldLevel">): boolean {
  return Boolean(plan.night && plan.lastToldLevel && levelStars(plan.night.level) < levelStars(plan.lastToldLevel))
}

/**
 * 계획을 세우거나 바꾸지 못했을 때 화면에 적을 말. 409는 그 밤의 계획이 이미 있는 것이다. 400 가운데 서버가 화면에 그대로
 * 보여 줄 말(해요체, 예: 한국 밖 좌표의 "지금은 한국 안의 위치만 볼 수 있어요.")을 준 것은 그대로 쓰고, 나머지 400은 날짜가
 * 맞지 않는 것으로 본다(서버의 그 밖의 400은 화면이 보내지 않는 모양의 요청이다)
 */
export function planFailureText(status: number, message: string): string {
  if (status === 409) return "이날 밤에는 이미 세운 계획이 있어요."
  if (status === 400) return /요\.?$/.test(message.trim()) ? message.trim() : "이날 밤은 계획할 수 없어요. 앞으로 7일 안의 밤을 골라 주세요."
  if (status === 404) return "이곳은 지금 계획할 수 없어요. 다른 곳을 골라 주세요."
  return "계획을 세우지 못했어요. 잠시 뒤에 다시 시도해 주세요."
}

/** 홈의 계획 카드에 올릴 계획. 가장 가까운 밤 하나다 */
export function nearestPlan(plans: readonly Plan[]): Plan | null {
  return plans.find((plan) => plan.status === "PLANNED") ?? null
}
