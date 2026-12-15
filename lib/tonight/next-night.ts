/**
 * 별 보기 어려운 밤에 알려 주는 "다음 좋은 밤"(백엔드 이슈 #51).
 *
 * 좋은 밤의 기준은 첫 화면이 "가장 좋은 곳"을 올리는 기준(`isWorthGoing`, 별 둘인 GOOD 이상)과 같다. 밤 고르기 칸의
 * 좋은 곳 수(`goodCount`, STRONG이나 GOOD)와 좋은 밤 알림의 기본 등급(`minLevel` GOOD)도 같은 선이라, 이 줄을 보고
 * 알림을 켜면 그 밤에 알림이 온다(알림 등급을 STRONG으로 올린 사람은 예외다).
 */
import type { RecommendationLevel } from "./types"
import { isWorthGoing } from "./wording"

export type NextNight =
  /** 고른 밤 뒤에 처음 오는 좋은 밤 */
  | { kind: "found"; date: string; level: RecommendationLevel }
  /** 남은 밤의 등급을 다 아는데 좋은 밤이 없다 */
  | { kind: "none" }
  /** 좋은 밤을 찾지 못했지만 등급을 모르는 밤(예보가 닿지 않거나 받지 못한 밤, 겨울 통제로 빠진 밤)이 있다 */
  | { kind: "unknown" }

/**
 * 고른 밤(`current`)이 좋은 밤이 아니면, 그 뒤 예보가 닿는 밤(`dates`, 오늘 밤부터 7일) 가운데 처음 오는 좋은 밤을 고른다.
 * 고른 밤이 이미 좋은 밤이면 null이라 줄을 두지 않는다. `levels`는 밤마다 그 밤 후보 가운데 가장 좋은 등급이고, 등급이 없는
 * 밤은 건너뛴다.
 */
export function nextGoodNight(
  dates: readonly string[],
  current: string,
  levels: ReadonlyMap<string, RecommendationLevel>,
): NextNight | null {
  const now = levels.get(current)
  if (now !== undefined && isWorthGoing(now)) return null
  let missing = false
  for (const date of dates) {
    if (date <= current) continue
    const level = levels.get(date)
    if (level === undefined) {
      missing = true
      continue
    }
    if (isWorthGoing(level)) return { kind: "found", date, level }
  }
  return missing ? { kind: "unknown" } : { kind: "none" }
}
