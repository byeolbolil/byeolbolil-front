/**
 * 관측 후기. 다녀온 사람이 그 밤을 넷 가운데 하나로 고르고 현장 사정을 여럿 고른다. 원하면 그 밤의 사진과 영상을
 * 세 개까지 붙이고 글을 함께 적는다. API는 백엔드 저장소 docs/API.md "관측 후기"에 있다.
 */
import type { ReportMedia } from "./media"
import type { MoonStage } from "./profile"
import type { Coordinates } from "./settings"
import { straightKm } from "./spots"
import { addDays, daysBetween, shortDate, weekdayOf } from "./time"

export type ReportOutcome = "CLEAR" | "PARTLY" | "CLOUDED" | "NO_ACCESS"
export type ReportCondition = "STREETLIGHTS" | "MANY_CARS" | "ICY_ROAD" | "RESTROOM_LOCKED"

export interface SpotReport {
  reportId: number
  /** 밤이 시작한 날짜 */
  nightDate: string
  /** 후기를 남긴 명소. 프로필에 실린 좌표 후기는 없다 */
  spotId?: number | null
  spotName?: string | null
  /** 남긴 사람. 프로필을 여는 데 쓴다. 이 값을 싣지 않는 서버에서는 없다 */
  memberId?: number
  nickname: string
  /** 남긴 사람의 달 단계. 이 값을 싣지 않는 서버에서는 없다 */
  moon?: MoonStage
  outcome: ReportOutcome
  conditions: ReportCondition[]
  /** 사진과 함께 적은 글. 남의 후기에서는 보이는 사진이 있고 가려진 사진이 없을 때만 온다 */
  text: string | null
  /** 붙은 사진과 영상. 올린 순서대로 */
  media: ReportMedia[]
  /** 처음 올린 시각(UTC ISO). 고쳐도 바뀌지 않는다. 이 값을 싣지 않는 서버에서는 없다 */
  createdAt?: string
}

export interface SpotReports {
  spotId: number
  total: number
  counts: Record<ReportOutcome, number>
  /** 늦은 밤부터 20개까지 */
  recent: SpotReport[]
  /** 로그인하지 않았으면 비어 있다 */
  mine: SpotReport[]
}

/** 고르는 순서. 화면에도 이 순서로 놓는다 */
export const OUTCOMES: ReadonlyArray<{ value: ReportOutcome; label: string }> = [
  { value: "CLEAR", label: "잘 보였어요" },
  { value: "PARTLY", label: "그럭저럭 보였어요" },
  { value: "CLOUDED", label: "구름에 가렸어요" },
  { value: "NO_ACCESS", label: "들어가지 못했어요" },
]

export const CONDITIONS: ReadonlyArray<{ value: ReportCondition; label: string }> = [
  { value: "STREETLIGHTS", label: "가로등이 켜져 있었어요" },
  { value: "MANY_CARS", label: "차가 많았어요" },
  { value: "ICY_ROAD", label: "길이 얼었어요" },
  { value: "RESTROOM_LOCKED", label: "화장실이 잠겨 있었어요" },
]

export function outcomeLabel(outcome: ReportOutcome): string {
  return OUTCOMES.find((item) => item.value === outcome)?.label ?? outcome
}

export function conditionLabel(condition: ReportCondition): string {
  return CONDITIONS.find((item) => item.value === condition)?.label ?? condition
}

/**
 * 후기 시트에서 바로 누르는 밤. 그 앞의 밤은 날짜로 고른다. 지난 밤은 날짜 제한 없이 남길 수 있고 미래의 밤은 막는다
 * (docs/decisions.md 2026-11-29 "후기 화면").
 */
export function quickNights(tonight: string): string[] {
  return [tonight, addDays(tonight, -1)]
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** 후기를 남길 수 있는 밤인지. 바른 날짜이고 오늘 밤보다 늦지 않아야 한다 */
export function isReportableNight(date: string, tonight: string): boolean {
  if (!ISO_DATE.test(date)) return false
  const [y, m, d] = date.split("-").map(Number)
  const parsed = new Date(Date.UTC(y, m - 1, d))
  if (parsed.getUTCFullYear() !== y || parsed.getUTCMonth() !== m - 1 || parsed.getUTCDate() !== d) return false
  return date <= tonight
}

/**
 * 사진을 찍은 시각(그 자리의 시계, "2026-11-28T02:10")이 든 밤. 정오 전에 찍었으면 전날 저녁에 시작한 밤이다.
 * 새벽 4시가 아니라 정오로 가르는 것은 박명이 끝날 때까지 찍은 사진도 그 밤의 것이기 때문이다.
 * 오늘 밤보다 늦으면(카메라 시계가 틀렸으면) null이다.
 */
export function nightOfShot(takenAt: string, tonight: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2})/.exec(takenAt)
  if (!match) return null
  const night = Number(match[2]) < 12 ? addDays(match[1], -1) : match[1]
  return isReportableNight(night, tonight) ? night : null
}

/**
 * 시트를 열 때 먼저 골라 둘 밤. 저녁 6시부터 새벽 4시 사이에 열면 지금 보내고 있는 밤(오늘 밤)이고,
 * 낮에 열면 다녀와서 남기는 것으로 보고 어젯밤이다. 서버가 새벽 4시 전에는 지난 저녁의 밤을 오늘 밤으로 보므로
 * 새벽에 열어도 오늘 밤이 방금 다녀온 밤이다. 18시는 서버가 그 밤의 평가를 적는 시각과 같다.
 *
 * @param hour 지금 한국 시간의 시(0~23)
 */
export function defaultReportNight(tonight: string, hour: number): string {
  return hour >= 18 || hour < 4 ? tonight : addDays(tonight, -1)
}

/** 지난 밤의 이름. "오늘 밤", "어젯밤", 그 앞은 "11/25 (수)" */
export function pastNightName(date: string, tonight: string): string {
  const diff = daysBetween(date, tonight)
  if (diff === 0) return "오늘 밤"
  if (diff === 1) return "어젯밤"
  return `${shortDate(date)} (${weekdayOf(date).slice(0, 1)})`
}

/** 이보다 오래된 후기는 날짜 대신 해와 달로 적는다. 한 계절이 지난 밤의 요일은 쓸모가 없다 */
export const OLD_REPORT_DAYS = 180

/**
 * 후기 목록의 날짜. 최근 일주일은 "어젯밤"이나 "11/25 (수)", 반년 안은 "8월 3일", 그보다 오래되면 "2023년 8월"이다.
 */
export function reportDateText(date: string, tonight: string): string {
  const diff = daysBetween(date, tonight)
  const [y, m, d] = date.split("-").map(Number)
  if (diff < 7) return pastNightName(date, tonight)
  if (diff < OLD_REPORT_DAYS) return `${m}월 ${d}일`
  return `${y}년 ${m}월`
}

/** 올린 시각의 한국 날짜(yyyy-MM-dd). 읽을 수 없으면 null */
export function seoulDateOf(instant: string): string | null {
  const time = Date.parse(instant)
  if (Number.isNaN(time)) return null
  return new Date(time + 9 * 3600_000).toISOString().slice(0, 10)
}

/** 올린 시각이 어느 밤인지. 오늘 밤처럼 한국 시간 새벽 4시 전이면 전날 밤이다. 읽을 수 없으면 null */
export function seoulNightOf(instant: string): string | null {
  const time = Date.parse(instant)
  if (Number.isNaN(time)) return null
  return new Date(time + (9 - 4) * 3600_000).toISOString().slice(0, 10)
}

/**
 * 다녀온 밤과 올린 날이 이만큼 떨어져 있어야 올린 날을 적는다(일). 그 밤에 바로 올리거나 다음 날 아침에 올린 후기는
 * 다녀온 밤만 보면 되므로 적지 않는다. 화면을 가볍게 하려는 정책값이다
 */
export const POSTED_LATE_DAYS = 2

/**
 * 후기를 올린 날. 다녀온 밤보다 `POSTED_LATE_DAYS`일 넘게 지나 올렸을 때만 "오늘 올림", "어제 올림", "11월 30일에 올림",
 * 해가 다르면 "2025년 3월 2일에 올림"이다. 올린 시각이 없거나(그 값을 싣지 않는 서버) 바로 올렸으면 null.
 * 얼마나 지났는지는 오늘 밤과 같은 새벽 4시 기준의 밤으로 센다. 다녀와서 새벽 1시에 올린 후기는 그 밤에 올린 것이다
 */
export function reportPostedText(nightDate: string, createdAt: string | undefined, tonight: string): string | null {
  const postedNight = createdAt ? seoulNightOf(createdAt) : null
  const posted = createdAt ? seoulDateOf(createdAt) : null
  if (!postedNight || !posted || daysBetween(nightDate, postedNight) < POSTED_LATE_DAYS) return null
  const ago = daysBetween(postedNight, tonight)
  if (ago <= 0) return "오늘 올림"
  if (ago === 1) return "어제 올림"
  const [y, m, d] = posted.split("-").map(Number)
  return y === Number(tonight.slice(0, 4)) ? `${m}월 ${d}일에 올림` : `${y}년 ${m}월 ${d}일에 올림`
}

/**
 * 후기 한 줄의 다녀온 밤과 올린 날. 올린 날을 적을 때는 다녀온 밤에 "밤"을 붙여 둘을 가른다("2023년 8월 밤").
 * `posted`가 null이면 다녀온 밤만 있다
 */
export function reportWhen(
  report: Pick<SpotReport, "nightDate" | "createdAt">,
  tonight: string,
): { night: string; posted: string | null } {
  const posted = reportPostedText(report.nightDate, report.createdAt, tonight)
  const night = reportDateText(report.nightDate, tonight)
  return { night: posted && !night.endsWith("밤") ? `${night} 밤` : night, posted }
}

/** `reportWhen`을 한 줄로. "2023년 8월 밤 · 11월 30일에 올림" */
export function reportWhenText(report: Pick<SpotReport, "nightDate" | "createdAt">, tonight: string): string {
  const { night, posted } = reportWhen(report, tonight)
  return posted ? `${night} · ${posted}` : night
}

/** 그 밤에 내가 남긴 후기 */
export function myReportOn(reports: SpotReports | null, nightDate: string): SpotReport | null {
  return reports?.mine.find((report) => report.nightDate === nightDate) ?? null
}

/** 후기 한 줄의 현장 사정. 없으면 빈 문자열 */
export function conditionsText(conditions: readonly ReportCondition[]): string {
  return conditions.map(conditionLabel).join(", ")
}

/** 응답 본문에서 `data`를 꺼낸다. 모양이 다르면 null */
export function unwrapReports(body: unknown): SpotReports | null {
  const data = (body as { data?: unknown } | null)?.data as Partial<SpotReports> | undefined
  if (!data || !Array.isArray(data.recent) || !Array.isArray(data.mine) || typeof data.counts !== "object") return null
  return data as SpotReports
}

/** 장소 화면의 후기 카드에 쓰는 것. 최근 후기의 작은 사진 몇 장과 가장 최근 후기. 근처 후기는 `recent`에 그 쪽의 후기를 넘긴다 */
export function reviewSummary(reports: Pick<SpotReports, "recent">, thumbs = 3): { thumbUrls: string[]; latest: SpotReport | null } {
  const thumbUrls = reports.recent
    .flatMap((report) => report.media ?? [])
    .filter((media) => !media.hidden && media.thumbUrl)
    .slice(0, thumbs)
    .map((media) => media.thumbUrl)
  return { thumbUrls, latest: reports.recent[0] ?? null }
}

/**
 * 명소 바로 옆에 남긴 내 좌표 후기인지. 명소의 최근 후기에는 명소 300m 안의 좌표 후기도 들지만(백엔드 docs/API.md "명소의 후기"),
 * 내 후기 목록(`mine`)에는 들지 않는다. 명소 주소로 고치거나 지우면 진짜 명소 후기가 새로 생기므로, 이런 후기는
 * 후기 ID로 고치고 지운다. 저장된 모습 그대로 `spotId`가 `null`이고 남긴 사람이 나다
 */
export function isOwnAdjacent(report: Pick<SpotReport, "spotId" | "memberId">, memberId: number | null | undefined): boolean {
  return report.spotId === null && memberId != null && report.memberId === memberId
}

export interface ReviewRow {
  report: SpotReport
  mine: boolean
  beyond: boolean
  /** 명소 바로 옆에 남긴 내 좌표 후기. 수정과 삭제는 후기 ID로 한다 */
  adjacent: boolean
}

/**
 * 후기 목록. 서버가 준 최근 후기(다녀온 밤이 늦은 것부터) 뒤에, 거기 들지 못한 내 후기(`beyond`)를 늦은 밤부터 붙인다.
 * 내 후기는 서버가 따로 준 것(가려진 사진까지 다 있는 것)으로 바꿔 둔다. `memberId`가 나이면 명소 바로 옆의 내 좌표 후기도
 * 내 후기(`adjacent`)로 센다.
 * 최근 후기와 내 지난 후기 사이에는 보이지 않는 남의 후기가 있을 수 있어 둘을 섞어 정렬하지 않는다
 */
export function reviewList(reports: SpotReports, memberId?: number | null): ReviewRow[] {
  const mine = new Map(reports.mine.map((report) => [report.reportId, report]))
  const seen = new Set<number>()
  const rows: ReviewRow[] = []
  for (const report of reports.recent) {
    seen.add(report.reportId)
    const own = mine.get(report.reportId)
    const adjacent = own === undefined && isOwnAdjacent(report, memberId)
    rows.push({ report: own ?? report, mine: own !== undefined || adjacent, beyond: false, adjacent })
  }
  const later = reports.mine
    .filter((report) => !seen.has(report.reportId))
    .sort((a, b) => (a.nightDate === b.nightDate ? b.reportId - a.reportId : a.nightDate < b.nightDate ? 1 : -1))
  for (const report of later) rows.push({ report, mine: true, beyond: true, adjacent: false })
  return rows
}

/** 목록에 들지 못한 후기 수. 서버가 최근 후기를 20개까지만 주기 때문이다 */
export function hiddenReviewCount(reports: SpotReports): number {
  const recentIds = new Set(reports.recent.map((report) => report.reportId))
  const listed = reports.recent.length + reports.mine.filter((report) => !recentIds.has(report.reportId)).length
  return Math.max(0, reports.total - listed)
}

/**
 * 자리가 함께 있는 후기. 근처 후기, 전국 최근 후기, 좌표 후기 남기기의 응답이 쓴다(백엔드 docs/API.md "좌표 후기와 근처 후기").
 * 명소 후기는 명소 좌표에 있고 늘 보인다. 좌표 후기는 위치를 공개하지 않았으면 남에게 `latitude`가 `null`로 온다.
 */
export interface PlacedReport extends SpotReport {
  /** 처음 남긴 시각(UTC) */
  createdAt: string
  spotId: number | null
  spotTitle: string | null
  /** 좌표 후기의 지역 이름(행정구역). 모르면 null */
  areaName: string | null
  locationPublic: boolean
  latitude: number | null
  longitude: number | null
  /** 중심에서 대략의 거리. 1km 단위로 올린 값이고 근처 후기의 `nearby`에만 온다 */
  distanceKm: number | null
  mine: boolean
}

export interface NearbyReports {
  latitude: number
  longitude: number
  radiusKm: number
  spotId: number | null
  /** 중심 명소의 후기. 좌표로 물었으면 비어 있다 */
  here: PlacedReport[]
  /** 반경 안의 다른 후기. 한 쪽에 20개 */
  nearby: PlacedReport[]
  page: number
  hasNext: boolean
}

export interface RecentReports {
  page: number
  hasNext: boolean
  reports: PlacedReport[]
}

/** 근처 후기의 반경. 서버의 기본값과 같다 */
export const NEARBY_RADIUS_KM = 5
/** 근처 후기를 물을 수 있는 가장 큰 반경 */
export const NEARBY_RADIUS_MAX_KM = 30

/** 후기가 남은 곳의 이름. 명소면 명소 이름, 좌표 후기면 지역 이름이다 */
export function reportPlaceName(report: PlacedReport): string {
  return report.spotTitle ?? report.areaName ?? "이름 모를 곳"
}

/** 후기 한 줄에 붙는 자리. "강릉시 왕산면 · 약 3km". 거리는 근처 후기에만 있다 */
export function reportPlaceLine(report: PlacedReport): string {
  const place = reportPlaceName(report)
  return report.distanceKm === null ? place : `${place} · 약 ${report.distanceKm}km`
}

/** 지도에서 자리를 보여 줄 수 있는 후기인지. 위치를 공개하지 않은 남의 후기는 좌표가 오지 않는다 */
export function canShowOnMap(report: PlacedReport): report is PlacedReport & { latitude: number; longitude: number } {
  return report.latitude !== null && report.longitude !== null
}

/** 신고로 가려진 사진이 붙어 있는지. 그런 좌표 후기는 위치를 공개할 수 없다 */
export function hasHiddenMedia(report: { media?: ReadonlyArray<{ hidden: boolean }> } | null | undefined): boolean {
  return (report?.media ?? []).some((media) => media.hidden)
}

/**
 * 후기를 남기지 못했을 때 화면에 보일 까닭. 사용자가 고칠 수 있는 것만 따로 알리고, 나머지는 null이다(앱이 일반 문구를 쓴다).
 */
export function reportFailureText(status: number, message: string): string | null {
  if (status === 429) return "좌표 후기는 하루 10개까지 남길 수 있어요."
  if (status === 400 && message.includes("한국")) return "한국 안에서만 후기를 남길 수 있어요."
  if (status === 400 && message.includes("아직 오지 않은 밤")) return "아직 오지 않은 밤에는 남길 수 없어요."
  return null
}

/** 응답 본문에서 근처 후기를 꺼낸다. 모양이 다르면 null */
export function unwrapNearby(body: unknown): NearbyReports | null {
  const data = (body as { data?: unknown } | null)?.data as Partial<NearbyReports> | undefined
  if (!data || !Array.isArray(data.here) || !Array.isArray(data.nearby)) return null
  return data as NearbyReports
}

/** 응답 본문에서 전국 최근 후기를 꺼낸다. 모양이 다르면 null */
export function unwrapRecent(body: unknown): RecentReports | null {
  const data = (body as { data?: unknown } | null)?.data as Partial<RecentReports> | undefined
  if (!data || !Array.isArray(data.reports)) return null
  return data as RecentReports
}

/** 쪽을 이어 붙인다. 앞 쪽과 겹치는 후기(그 사이에 새로 올라와 밀린 것)는 한 번만 둔다 */
export function appendPage<T extends { reportId: number }>(shown: readonly T[], next: readonly T[]): T[] {
  const seen = new Set(shown.map((report) => report.reportId))
  return [...shown, ...next.filter((report) => !seen.has(report.reportId))]
}

/**
 * 같은 사람이 같은 밤에 이 거리 안에 남긴 좌표 후기가 있으면, 서버는 새로 만들지 않고 그 후기를 통째로 바꾼다(km).
 * 백엔드 docs/API.md "좌표에 후기 남기기"
 */
export const POINT_MERGE_KM = 1

/**
 * 좌표 후기를 새로 남기면 서버가 고쳐 쓸 내 후기. 그 밤에 그 자리에서 1km 안에 남긴 내 좌표 후기 중 가장 가까운 것이고,
 * 없으면 null이다. 내 후기에는 위치를 밝히지 않았어도 좌표가 온다
 */
export function mergedPointReport(reports: readonly PlacedReport[], nightDate: string, at: Coordinates): PlacedReport | null {
  let best: { report: PlacedReport; km: number } | null = null
  for (const report of reports) {
    if (!report.mine || report.spotId !== null || report.nightDate !== nightDate) continue
    if (report.latitude === null || report.longitude === null) continue
    const km = straightKm(at, { lat: report.latitude, lon: report.longitude })
    if (km <= POINT_MERGE_KM && (!best || km < best.km)) best = { report, km }
  }
  return best?.report ?? null
}
