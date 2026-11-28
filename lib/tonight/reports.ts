/**
 * 관측 후기. 다녀온 사람이 그 밤을 넷 가운데 하나로 고르고 현장 사정을 여럿 고른다. 원하면 그 밤의 사진과 영상을
 * 세 개까지 붙이고 글을 함께 적는다. API는 백엔드 저장소 docs/API.md "관측 후기"에 있다.
 */
import type { ReportMedia } from "./media"
import { addDays, daysBetween, shortDate, weekdayOf } from "./time"

export type ReportOutcome = "CLEAR" | "PARTLY" | "CLOUDED" | "NO_ACCESS"
export type ReportCondition = "STREETLIGHTS" | "MANY_CARS" | "ICY_ROAD" | "RESTROOM_LOCKED"

export interface SpotReport {
  reportId: number
  /** 밤이 시작한 날짜 */
  nightDate: string
  nickname: string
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

/** 서버와 같다. 오늘 밤부터 7일 전 밤까지 남길 수 있다 */
export const REPORTABLE_PAST_NIGHTS = 7

/** 후기를 남길 수 있는 밤. 오늘 밤부터 거꾸로 7일 전 밤까지 여덟 밤이다 */
export function reportableNights(tonight: string): string[] {
  return Array.from({ length: REPORTABLE_PAST_NIGHTS + 1 }, (_, i) => addDays(tonight, -i))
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
