import { describe, expect, it } from "vitest"
import { makePlace } from "./__fixtures__"
import { tonightAt } from "./share-card"
import type { NightRecommendation, NightSummary } from "./types"
import { weekendDescription, weekendNights, weekendRangeText, weekendTitle, weekendView } from "./weekend"

function night(date: string, places: NightRecommendation["places"]): NightRecommendation {
  return {
    date,
    criteria: { minClearHours: 3, preferBefore: "02:00", maxTravelMinutes: null },
    candidateCount: places.length,
    evaluatedCount: places.length,
    excludedByTravelCount: 0,
    places,
    closedPlaces: [],
  } as NightRecommendation
}

describe("주말의 두 밤", () => {
  // 2026-12-13이 일요일이다
  it.each([
    ["2026-12-13", "일요일", ["2026-12-18", "2026-12-19"]],
    ["2026-12-14", "월요일", ["2026-12-18", "2026-12-19"]],
    ["2026-12-15", "화요일", ["2026-12-18", "2026-12-19"]],
    ["2026-12-16", "수요일", ["2026-12-18", "2026-12-19"]],
    ["2026-12-17", "목요일", ["2026-12-18", "2026-12-19"]],
    ["2026-12-18", "금요일", ["2026-12-18", "2026-12-19"]],
    ["2026-12-19", "토요일", ["2026-12-19", "2026-12-25"]],
  ])("오늘 밤이 %s(%s)이면 %j", (tonight, _weekday, expected) => {
    expect(weekendNights(tonight)).toEqual(expected)
  })

  it("두 밤은 늘 오늘 밤부터 일곱 밤 안이다", () => {
    for (let day = 13; day <= 19; day += 1) {
      const tonight = `2026-12-${day}`
      for (const date of weekendNights(tonight)) {
        const diff = (Date.parse(date) - Date.parse(tonight)) / 86_400_000
        expect(diff).toBeGreaterThanOrEqual(0)
        expect(diff).toBeLessThanOrEqual(6)
      }
    }
  })

  it("새벽 4시 전에는 전날 밤으로 센다(한국 시간)", () => {
    // 토요일 새벽 3시 59분은 아직 금요일 밤이다
    expect(weekendNights(tonightAt(new Date("2026-12-18T18:59:00Z")))).toEqual(["2026-12-18", "2026-12-19"])
    // 토요일 새벽 4시부터는 토요일 밤과 다음 금요일이다
    expect(weekendNights(tonightAt(new Date("2026-12-18T19:00:00Z")))).toEqual(["2026-12-19", "2026-12-25"])
    // 일요일 새벽 2시는 아직 토요일 밤이다
    expect(weekendNights(tonightAt(new Date("2026-12-19T17:00:00Z")))).toEqual(["2026-12-19", "2026-12-25"])
    // 일요일 새벽 4시부터는 다가오는 금요일과 토요일이다
    expect(weekendNights(tonightAt(new Date("2026-12-19T19:00:00Z")))).toEqual(["2026-12-25", "2026-12-26"])
  })
})

describe("주말의 화면 값", () => {
  const summary: NightSummary = {
    startDate: "2026-12-15",
    nights: [
      { date: "2026-12-15", level: "NO" },
      { date: "2026-12-16", level: "NO" },
      { date: "2026-12-17", level: "STRONG" },
      { date: "2026-12-18", level: "MAYBE" },
      { date: "2026-12-19", level: "GOOD" },
      { date: "2026-12-20", level: "GOOD" },
      { date: "2026-12-21", level: "GOOD" },
    ],
  }
  const friday = night("2026-12-18", [makePlace({ id: 1, spotId: 1, name: "군산 새만금", level: "MAYBE", forecastIssuedAt: "2026-12-15T03:00:00+09:00" })])
  const saturday = night("2026-12-19", [
    makePlace({ id: 2, spotId: 2, name: "강릉 안반데기", level: "GOOD", bestWindow: { start: "2026-12-19T21:00:00+09:00", end: "2026-12-20T03:00:00+09:00", hours: 6 }, forecastIssuedAt: "2026-12-15T09:00:00+09:00" }),
    makePlace({ id: 3, spotId: 3, name: "영양 반딧불이공원", level: "GOOD" }),
    makePlace({ id: 4, type: "BOOKMARK", spotId: undefined, name: "내 자리", level: "GOOD" }),
    makePlace({ id: 5, spotId: 5, name: "화천", level: "GOOD" }),
    makePlace({ id: 6, spotId: 6, name: "넷째", level: "GOOD" }),
  ])
  const view = weekendView("2026-12-15", summary, new Map([["2026-12-18", friday], ["2026-12-19", saturday]]))

  it("가볼 만한 곳 셋까지 그 밤의 명소 주소로 잇는다", () => {
    expect(view.nights[1]).toMatchObject({ date: "2026-12-19", name: "토요일 밤", dateText: "12월 19일 토요일 밤", empty: null, next: null })
    expect(view.nights[1].places).toEqual([
      { href: "/s/2/2026-12-19", name: "강릉 안반데기", level: "GOOD", window: "밤 9시 – 새벽 3시" },
      { href: "/s/3/2026-12-19", name: "영양 반딧불이공원", level: "GOOD" },
      { href: "/s/5/2026-12-19", name: "화천", level: "GOOD" },
    ])
  })

  it("가볼 만한 곳이 없는 밤은 첫 화면의 말로 사정을 적고 다음 좋은 밤을 알린다", () => {
    expect(view.nights[0]).toMatchObject({
      name: "금요일 밤",
      places: [],
      missing: false,
      empty: { title: "별 보기 아쉬운 밤이에요", detail: "갈 수 있는 곳 중에 가 볼 만한 곳이 없어요" },
      next: { date: "2026-12-19", text: "토요일 밤은 별 보기 좋아요" },
    })
  })

  it("예보가 가장 최근에 나온 시각을 적는다", () => {
    expect(view.issuedAt).toBe("12/15 아침 9시")
  })

  it("추천을 불러오지 못한 밤은 그렇다고 적는다", () => {
    const missing = weekendView("2026-12-15", null, new Map())
    expect(missing.nights.map((item) => item.missing)).toEqual([true, true])
    expect(missing.nights[0].empty?.title).toBe("예보를 불러오지 못했어요")
    expect(missing.issuedAt).toBeNull()
  })

  it("이번 주에 좋은 밤이 더 없으면 그렇다고 적는다", () => {
    const bleak: NightSummary = { ...summary, nights: summary.nights.map((item) => ({ date: item.date, level: "NO" as const })) }
    const cloudy = night("2026-12-19", [makePlace({ id: 2, spotId: 2, level: "NO" })])
    const result = weekendView("2026-12-15", bleak, new Map([["2026-12-18", night("2026-12-18", [makePlace({ level: "NO" })])], ["2026-12-19", cloudy]]))
    expect(result.nights[1].next).toEqual({ date: null, text: "앞으로 7일 동안은 별 보기 좋은 밤이 없어요." })
    expect(result.nights[1].empty?.title).toBe("구름이 많은 밤이에요")
  })

  it("제목은 두 밤의 날짜를, 설명은 밤마다의 곳이나 사정을 적는다", () => {
    expect(weekendRangeText(["2026-12-18", "2026-12-19"])).toBe("12월 18일 금요일과 19일 토요일 밤")
    expect(weekendRangeText(["2026-12-26", "2027-01-01"])).toBe("12월 26일 토요일과 1월 1일 금요일 밤")
    expect(weekendTitle(view)).toBe("이번 주말 별 보기 좋은 곳: 12월 18일 금요일과 19일 토요일 밤 | 별볼일")
    expect(weekendDescription(view)).toBe(
      "금요일 밤은 별 보기 아쉬운 밤이에요. 토요일 밤에 별 보기 좋은 곳은 강릉 안반데기, 영양 반딧불이공원, 화천이에요.",
    )
  })
})
