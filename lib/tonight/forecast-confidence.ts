import { daysBetween } from "./time"

/** 밤의 예보를 얼마나 믿을 수 있는지. 응답에는 이 값이 없어서 오늘 밤에서 며칠 뒤인지로 정한다 */
export type ForecastConfidence = "high" | "medium" | "low"

/**
 * 구간은 백엔드 `docs/SCORING.md` "관측 시간대"의 이번 주 예보 신뢰도를 그대로 쓴다: 내일까지 높음, 사흘 뒤까지 보통,
 * 그 뒤 낮음. 구름 예보의 오차가 예보 시점이 멀수록 커진다는 Ye & Chen, "How Good is the Cloud Cover Forecast?",
 * MNRAS 428, 3288 (2013), arXiv:1104.1700에 기댄 것이고, 경계 자체는 별볼일이 정한 정책값이다.
 */
export function forecastConfidence(tonight: string, date: string): ForecastConfidence {
  const days = daysBetween(tonight, date)
  if (days <= 1) return "high"
  if (days <= 3) return "medium"
  return "low"
}
