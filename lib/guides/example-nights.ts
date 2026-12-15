import type { RecommendationLevel } from "@/lib/tonight/types"

/**
 * 안내 그림에 쓰는 예시 밤. 칸 하나가 한 시간이고 값은 구름량(%)이다. 실제 예보가 아니다.
 * 앱의 등급 규칙(백엔드 `NightAssessmentEngine`)으로 매겨도 같은 등급이 나와야 한다. `example-nights.test.ts`가 맞춰 본다.
 */

/** 이 이하면 맑은 시간이다 */
export const CLEAR_MAX = 30

export interface ExampleNight {
  level: RecommendationLevel
  hours: readonly number[]
  /** 추천 시간의 처음과 끝 칸 */
  best?: readonly [number, number]
}

/** 등급 네 가지의 밤 띠. 처음과 끝 칸은 해가 막 졌거나 곧 뜨는 때라 어두운 시간으로 세지 않는다 */
export const GRADE_NIGHTS: readonly ExampleNight[] = [
  { level: "STRONG", hours: [5, 5, 5, 5, 5, 5, 5, 45, 10, 40, 70, 80], best: [1, 6] },
  { level: "GOOD", hours: [10, 5, 10, 60, 75, 80, 90, 85, 70, 75, 80, 85], best: [1, 2] },
  { level: "MAYBE", hours: [90, 85, 80, 70, 10, 75, 90, 95, 85, 80, 90, 95], best: [4, 4] },
  { level: "NO", hours: [90, 95, 100, 90, 85, 95, 100, 100, 95, 90, 95, 100] },
]

/** 구름 막대와 30% 선으로 맑은 시간을 보여 주는 밤. 모든 칸이 어두운 시간이다 */
export const CLEAR_RUN_HOURS: readonly number[] = [20, 12, 6, 14, 8, 24, 50, 66, 82, 72]
