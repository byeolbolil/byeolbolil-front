/**
 * 관측 후기. 다녀온 사람이 그 밤을 넷 가운데 하나로 고르고 현장 사정을 여럿 고른다. 원하면 그 밤의 사진과 영상을
 * 세 개까지 붙이고 글을 함께 적는다. API는 백엔드 저장소 docs/API.md "관측 후기"에 있다.
 */
import type { ReportMedia } from "./media"
import type { MoonStage } from "./profile"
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

/** 장소 화면의 후기 카드에 쓰는 것. 최근 후기의 작은 사진 몇 장과 가장 최근 후기 */
export function reviewSummary(reports: SpotReports, thumbs = 3): { thumbUrls: string[]; latest: SpotReport | null } {
  const thumbUrls = reports.recent
    .flatMap((report) => report.media ?? [])
    .filter((media) => !media.hidden && media.thumbUrl)
    .slice(0, thumbs)
    .map((media) => media.thumbUrl)
  return { thumbUrls, latest: reports.recent[0] ?? null }
}

/**
 * 후기 목록. 서버가 준 최근 후기(다녀온 밤이 늦은 것부터) 뒤에, 거기 들지 못한 내 후기(`beyond`)를 늦은 밤부터 붙인다.
 * 내 후기는 서버가 따로 준 것(가려진 사진까지 다 있는 것)으로 바꿔 둔다.
 * 최근 후기와 내 지난 후기 사이에는 보이지 않는 남의 후기가 있을 수 있어 둘을 섞어 정렬하지 않는다
 */
export function reviewList(reports: SpotReports): Array<{ report: SpotReport; mine: boolean; beyond: boolean }> {
  const mine = new Map(reports.mine.map((report) => [report.reportId, report]))
  const seen = new Set<number>()
  const rows: Array<{ report: SpotReport; mine: boolean; beyond: boolean }> = []
  for (const report of reports.recent) {
    seen.add(report.reportId)
    const own = mine.get(report.reportId)
    rows.push({ report: own ?? report, mine: own !== undefined, beyond: false })
  }
  const later = reports.mine
    .filter((report) => !seen.has(report.reportId))
    .sort((a, b) => (a.nightDate === b.nightDate ? b.reportId - a.reportId : a.nightDate < b.nightDate ? 1 : -1))
  for (const report of later) rows.push({ report, mine: true, beyond: true })
  return rows
}

/** 목록에 들지 못한 후기 수. 서버가 최근 후기를 20개까지만 주기 때문이다 */
export function hiddenReviewCount(reports: SpotReports): number {
  const recentIds = new Set(reports.recent.map((report) => report.reportId))
  const listed = reports.recent.length + reports.mine.filter((report) => !recentIds.has(report.reportId)).length
  return Math.max(0, reports.total - listed)
}
