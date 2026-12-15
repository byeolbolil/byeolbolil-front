import { describe, expect, it } from "vitest"
import { CLEAR_MAX, CLEAR_RUN_HOURS, GRADE_NIGHTS } from "./example-nights"

/**
 * 백엔드 `NightAssessmentEngine`의 등급 규칙을 구름만으로 옮긴 것. 예시는 모두 새벽 2시 전의 밤으로 본다.
 * 어두운 시간의 절반도 맑지 않거나 추천 시간의 앞뒤가 모두 구름이면 별 둘까지, 둘 다면 별 하나까지다.
 */
function levelOf(dark: readonly number[], start: number, end: number) {
  const length = end - start + 1
  const base = length >= 3 ? 3 : length >= 2 ? 2 : 1
  const mostlyClear = dark.filter((cover) => cover <= CLEAR_MAX).length >= dark.length * 0.5
  const cloudyOnBothSides = start > 0 && end < dark.length - 1
  const limit = 3 - (mostlyClear ? 0 : 1) - (cloudyOnBothSides ? 1 : 0)
  return (["NO", "MAYBE", "GOOD", "STRONG"] as const)[Math.min(base, limit)]
}

describe("안내 그림의 예시 밤", () => {
  it("등급 예시는 앱의 규칙으로 매겨도 그 등급이다", () => {
    for (const night of GRADE_NIGHTS) {
      const dark = night.hours.slice(1, -1)
      if (!night.best) {
        expect(dark.some((cover) => cover <= CLEAR_MAX)).toBe(false)
        continue
      }
      const [start, end] = [night.best[0] - 1, night.best[1] - 1]
      expect(dark.slice(start, end + 1).every((cover) => cover <= CLEAR_MAX)).toBe(true)
      expect(levelOf(dark, start, end)).toBe(night.level)
    }
  })

  it("맑은 시간 그림의 밤은 별 보기 아주 좋은 밤이다", () => {
    const clear = CLEAR_RUN_HOURS.map((cover) => cover <= CLEAR_MAX)
    expect(levelOf(CLEAR_RUN_HOURS, clear.indexOf(true), clear.lastIndexOf(true))).toBe("STRONG")
  })
})
