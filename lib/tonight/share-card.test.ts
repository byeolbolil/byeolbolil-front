import { describe, expect, it } from "vitest"
import { cardDateText, shareCardOf, shareMeta, tonightAt } from "./share-card"
import type { WeekNight, WeekOutlook } from "./week"

const NOW = new Date("2026-11-28T12:00:00Z") // 한국 시간 28일 밤 9시

function night(date: string, level: WeekNight["level"]): WeekNight {
  return {
    date,
    level,
    pattern: level === "NO" ? "CLOUDY_ALL_NIGHT" : "CLEAR_ALL_NIGHT",
    notes: [],
    bestWindow: level === "NO" ? undefined : { start: `${date}T19:00:00+09:00`, end: `${date}T02:00:00+09:00`, hours: 7 },
    moonBrightness: 0.1,
    moon: { illuminatedFraction: 0.2, waxing: true },
    hours: [],
  }
}

const outlook: WeekOutlook = {
  startDate: "2026-11-28",
  dates: ["2026-11-28", "2026-11-29", "2026-11-30"],
  places: [
    {
      type: "SPOT",
      id: 13,
      spotId: 13,
      name: "제천 덕주산성",
      latitude: 36.86206,
      longitude: 128.09643,
      forecastSource: "OPEN_METEO",
      forecastIssuedAt: "2026-11-28T21:00:00+09:00",
      nights: [night("2026-11-28", "GOOD"), night("2026-11-29", "STRONG"), night("2026-11-30", "NO")],
    },
  ],
}

describe("공유 카드", () => {
  it("주소의 밤이 예보 안이면 그 밤의 등급과 시간대, 달, 예보 시각을 담는다", () => {
    const card = shareCardOf({ kind: "spot", spotId: 13, date: "2026-11-29" }, outlook, null, NOW)
    expect(card).toEqual({
      name: "제천 덕주산성",
      date: "2026-11-29",
      level: "STRONG",
      levelText: "별 보기 아주 좋아요",
      window: "저녁 7시 – 새벽 2시",
      moon: { illuminatedFraction: 0.2, waxing: true, name: "초승달" },
      issuedAt: "11/28 밤 9시",
    })
  })

  it("지난 밤의 주소는 오늘 밤을 담는다", () => {
    const card = shareCardOf({ kind: "spot", spotId: 13, date: "2026-11-20" }, outlook, null, NOW)
    expect(card.date).toBe("2026-11-28")
    expect(card.level).toBe("GOOD")
  })

  it("흐린 밤은 시간대 없이 담는다", () => {
    const card = shareCardOf({ kind: "spot", spotId: 13, date: "2026-11-30" }, outlook, null, NOW)
    expect(card.levelText).toBe("별 보기 어려워요")
    expect(card.window).toBeUndefined()
  })

  it("예보를 받지 못했으면 이름과 날짜만 담는다", () => {
    expect(shareCardOf({ kind: "at", lat: 37.55, lon: 126.91, date: "2026-11-29" }, null, "마포구 근처", NOW)).toEqual({
      name: "마포구 근처",
      date: "2026-11-29",
    })
    expect(shareCardOf({ kind: "spot", spotId: 13, date: null }, null, null, NOW)).toEqual({ name: null, date: "2026-11-28" })
  })

  it("오늘 밤이 통제 기간이면 길이 막혔다고 담는다", () => {
    const closed: WeekOutlook = {
      ...outlook,
      places: [{ ...outlook.places[0], closedFrom: "2026-11-20", closedUntil: "2027-04-01", nights: [] }],
    }
    const card = shareCardOf({ kind: "spot", spotId: 2, date: null }, closed, null, NOW)
    expect(card).toEqual({ name: "제천 덕주산성", date: "2026-11-28", closed: true })
    expect(shareMeta(card).description).toBe("이날 밤은 길이 막혀 있어요. 다른 밤을 살펴보세요.")
  })

  it("공유한 밤이 통제 기간이면 오늘 밤의 등급으로 바꾸지 않고 그 밤에 길이 막혔다고 담는다", () => {
    const closed: WeekOutlook = {
      ...outlook,
      places: [{ ...outlook.places[0], closedFrom: "2026-11-30", closedUntil: "2027-04-01", nights: [night("2026-11-28", "GOOD")] }],
    }
    const card = shareCardOf({ kind: "spot", spotId: 2, date: "2026-11-30" }, closed, null, NOW)
    expect(card).toEqual({ name: "제천 덕주산성", date: "2026-11-30", closed: true })
  })

  it("제목은 장소와 날짜, 설명은 등급과 시간대와 달이다", () => {
    const meta = shareMeta(shareCardOf({ kind: "spot", spotId: 13, date: "2026-11-29" }, outlook, null, NOW))
    expect(meta).toEqual({
      title: "제천 덕주산성 · 11월 29일 일요일 밤",
      description: "별 보기 아주 좋아요. 저녁 7시 – 새벽 2시에 맑아요. 초승달.",
    })
  })

  it("이름을 모르면 서비스 이름으로 부른다", () => {
    expect(shareMeta({ name: null, date: "2026-11-29" }).title).toBe("별볼일 · 11월 29일 일요일 밤")
  })
})

describe("날짜", () => {
  it("카드의 날짜는 월, 일, 요일로 적는다", () => {
    expect(cardDateText("2026-12-05")).toBe("12월 5일 토요일 밤")
  })

  it("새벽 4시 전에는 지난 저녁에 시작한 밤이다", () => {
    expect(tonightAt(new Date("2026-11-28T18:30:00Z"))).toBe("2026-11-28") // 한국 시간 29일 새벽 3시 30분
    expect(tonightAt(new Date("2026-11-28T19:30:00Z"))).toBe("2026-11-29") // 한국 시간 29일 새벽 4시 30분
  })
})
