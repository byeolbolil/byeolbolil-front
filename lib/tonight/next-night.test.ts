import { describe, expect, it } from "vitest"
import { nextGoodNight } from "./next-night"
import type { RecommendationLevel } from "./types"

const DATES = ["2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21"]
const levels = (entries: Record<string, RecommendationLevel>) => new Map(Object.entries(entries))

describe("nextGoodNight", () => {
  it("고른 밤이 이미 좋은 밤이면 줄을 두지 않는다", () => {
    expect(nextGoodNight(DATES, "2026-12-15", levels({ "2026-12-15": "GOOD", "2026-12-16": "STRONG" }))).toBeNull()
    expect(nextGoodNight(DATES, "2026-12-15", levels({ "2026-12-15": "STRONG" }))).toBeNull()
  })

  it("고른 밤 뒤에 처음 오는 GOOD 이상의 밤을 고른다", () => {
    const week = levels({
      "2026-12-15": "NO",
      "2026-12-16": "MAYBE",
      "2026-12-17": "GOOD",
      "2026-12-18": "STRONG",
      "2026-12-19": "NO",
      "2026-12-20": "NO",
      "2026-12-21": "NO",
    })
    expect(nextGoodNight(DATES, "2026-12-15", week)).toEqual({ kind: "found", date: "2026-12-17", level: "GOOD" })
  })

  it("고른 밤보다 앞의 좋은 밤은 보지 않는다", () => {
    const week = levels({ "2026-12-15": "STRONG", "2026-12-16": "NO", "2026-12-17": "NO", "2026-12-18": "GOOD" })
    expect(nextGoodNight(DATES, "2026-12-16", week)).toEqual({ kind: "found", date: "2026-12-18", level: "GOOD" })
  })

  it("일주일 내내 나쁜 밤이면 없다고 한다", () => {
    const week = levels(Object.fromEntries(DATES.map((date) => [date, date === "2026-12-17" ? "MAYBE" : "NO"])) as Record<string, RecommendationLevel>)
    expect(nextGoodNight(DATES, "2026-12-15", week)).toEqual({ kind: "none" })
  })

  it("마지막 밤을 고르면 볼 밤이 남지 않아 없다고 한다", () => {
    expect(nextGoodNight(DATES, "2026-12-21", levels({ "2026-12-21": "NO" }))).toEqual({ kind: "none" })
  })

  it("등급을 모르는 밤은 건너뛰고 그 뒤의 좋은 밤을 고른다", () => {
    const week = levels({ "2026-12-15": "NO", "2026-12-17": "NO", "2026-12-19": "GOOD" })
    expect(nextGoodNight(DATES, "2026-12-15", week)).toEqual({ kind: "found", date: "2026-12-19", level: "GOOD" })
  })

  it("좋은 밤이 없어도 모르는 밤이 있으면 없다고 하지 않는다", () => {
    // 예보가 닿지 않은 밤이나 겨울 통제로 빠진 밤이 섞여 있으면 그 밤이 좋을 수도 있다
    const week = levels({ "2026-12-15": "NO", "2026-12-16": "NO", "2026-12-17": "MAYBE", "2026-12-18": "NO", "2026-12-19": "NO" })
    expect(nextGoodNight(DATES, "2026-12-15", week)).toEqual({ kind: "unknown" })
    expect(nextGoodNight(DATES, "2026-12-15", new Map())).toEqual({ kind: "unknown" })
  })

  it("고른 밤의 등급을 몰라도 그 뒤를 본다", () => {
    expect(nextGoodNight(DATES, "2026-12-15", levels({ "2026-12-16": "GOOD" }))).toEqual({ kind: "found", date: "2026-12-16", level: "GOOD" })
  })
})
