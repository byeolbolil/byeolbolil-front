import { describe, expect, it } from "vitest"
import recorded from "./__fixtures__/events-2026-12-15.json"
import { makePlace } from "./__fixtures__"
import {
  darkAction,
  eventDescription,
  eventFacts,
  eventIdParts,
  eventListItems,
  eventNightText,
  eventPageMetadata,
  eventsIndexMeta,
  eventTitle,
  forecastAction,
  forecastFrom,
  lookupEvent,
} from "./event-page"
import { unwrapEventList, type UpcomingEvent } from "./sky-events"
import type { Spot, SpotSky } from "./spot-page"
import type { NightRecommendation } from "./types"

/** 2026-12-15에 운영 API가 남한 가운데쯤(36.5, 127.8)에서 본 값으로 준 다가오는 현상. 셋 다 예보 밖이다 */
const list = unwrapEventList(structuredClone(recorded))
const quadrantids = list.events[0]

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

function spot(id: number, title: string, kind: Spot["kind"] = "OPEN_SITE"): Spot {
  return { id, title, kind, address: "", latitude: 37, longitude: 128, tags: [] }
}

describe("현상 응답", () => {
  it("오늘 밤, 달, 출처를 함께 받는다", () => {
    expect(list.startDate).toBe("2026-12-15")
    expect(list.events.map((item) => item.event.id)).toEqual(["2027-quadrantids", "2027-perseids", "2027-geminids"])
    expect(quadrantids.moon).toEqual({ illuminatedFraction: 0.15, waxing: false, rise: "2027-01-04T04:41:00+09:00", set: "2027-01-03T13:35:00+09:00" })
    expect(quadrantids.source?.startsWith("잠정:")).toBe(true)
  })
})

describe("현상 페이지의 사실", () => {
  it("밤은 밤부터 새벽까지로 적고 달이 바뀌면 뒤에도 달을 적는다", () => {
    expect(eventNightText("2027-01-03")).toBe("1월 3일 일요일 밤부터 4일 새벽까지")
    expect(eventNightText("2026-12-31")).toBe("12월 31일 목요일 밤부터 1월 1일 새벽까지")
    // 오늘 밤과 해가 다르면 해를 붙인다
    expect(eventNightText("2027-01-03", "2026-12-15")).toBe("2027년 1월 3일 일요일 밤부터 4일 새벽까지")
    expect(eventNightText("2027-01-03", "2027-01-01")).toBe("1월 3일 일요일 밤부터 4일 새벽까지")
  })

  it("받은 값만 옮긴다. 극대, 유성이 나오는 쪽, 달, 달 없는 때, ZHR", () => {
    expect(eventFacts(quadrantids)).toEqual([
      { title: "가장 많이 떨어지는 때", detail: "1월 4일 낮 12시 25분" },
      { title: "유성이 나오는 쪽", detail: "밤 12시 50분 – 아침 6시 9분에 떠 있어요" },
      { title: "달", detail: "그믐달이에요. 새벽 4시 41분에 떠요" },
      { title: "달 없이 보는 때", detail: "밤 12시 50분 – 새벽 4시 41분" },
      { title: "한 시간에 떨어지는 수", detail: "이상적인 하늘에서 시간당 80개" },
    ])
  })

  it("달이 내내 떠 있으면 그렇다고 적는다(2027 쌍둥이자리, 보름달)", () => {
    const geminids = list.events[2]
    const facts = eventFacts(geminids)
    expect(facts.find((fact) => fact.title === "달")?.detail.startsWith("보름달이에요")).toBe(true)
    expect(facts.find((fact) => fact.title === "달 없이 보는 때")?.detail).toBe("유성이 나오는 쪽이 떠 있는 동안 달도 떠 있어요")
  })

  it("자리 없이 받은 값이면 시각과 달은 적지 않는다", () => {
    const bare: UpcomingEvent = { ...quadrantids, moon: undefined, event: { ...quadrantids.event, visible: undefined, moonless: undefined } }
    expect(eventFacts(bare).map((fact) => fact.title)).toEqual(["가장 많이 떨어지는 때", "한 시간에 떨어지는 수"])
  })

  it("월식은 가장 깊이 가려지는 때와 보이는 때를 적는다", () => {
    const eclipse: UpcomingEvent = {
      night: "2026-03-03",
      withinForecast: true,
      event: { id: "2026-lunar-eclipse-0303", type: "LUNAR_ECLIPSE", name: "개기월식", peak: "2026-03-03T20:33:00+09:00", visible: [] },
    }
    expect(eventFacts(eclipse)).toEqual([
      { title: "가장 깊이 가려지는 때", detail: "3월 3일 저녁 8시 33분" },
      { title: "보이는 때", detail: "달이 진 뒤라 안 보여요" },
    ])
  })
})

describe("주소의 현상 찾기", () => {
  it("다가오는 현상은 그대로 찾는다", () => {
    expect(lookupEvent(list, "2027-quadrantids")).toEqual({ kind: "upcoming", item: quadrantids })
  })

  it("지난 현상은 같은 이름의 다음 현상으로 잇는다", () => {
    expect(lookupEvent(list, "2026-geminids")).toEqual({ kind: "past", next: list.events[2] })
    expect(lookupEvent(list, "2026-lunar-eclipse-0303")).toEqual({ kind: "past", next: null })
  })

  it("모양이 다르거나 오지 않은 해의 주소는 없는 현상이다", () => {
    expect(lookupEvent(list, "2028-geminids").kind).toBe("unknown")
    expect(lookupEvent(list, "geminids").kind).toBe("unknown")
    expect(lookupEvent(list, "2026-Geminids").kind).toBe("unknown")
    expect(eventIdParts("2026-lunar-eclipse-0303")).toEqual({ year: 2026, slug: "lunar-eclipse-0303" })
  })
})

describe("예보가 닿는 밤", () => {
  const within: UpcomingEvent = { ...quadrantids, night: "2026-12-18", withinForecast: true }

  it("가볼 만한 곳을 순서대로 그 밤의 명소 주소로 잇는다", () => {
    const recommendation = night("2026-12-18", [
      makePlace({ id: 7, spotId: 7, name: "가", level: "STRONG", bestWindow: { start: "2026-12-18T19:00:00+09:00", end: "2026-12-19T02:00:00+09:00", hours: 7 } }),
      makePlace({ id: 8, spotId: 8, name: "나", level: "GOOD" }),
      makePlace({ id: 9, spotId: 9, name: "다", level: "MAYBE" }),
    ])
    expect(forecastAction(within.night, recommendation)).toEqual({
      kind: "forecast",
      rows: [
        { href: "/s/7/2026-12-18", name: "가", sub: "저녁 7시 – 새벽 2시에 맑아요", level: "STRONG" },
        { href: "/s/8/2026-12-18", name: "나", sub: "별 보기 좋아요", level: "GOOD" },
      ],
      empty: null,
      appHref: "/s/7/2026-12-18",
    })
  })

  it("가볼 만한 곳이 없으면 첫 화면이 쓰는 그 밤의 사정을 적는다", () => {
    const action = forecastAction("2026-12-18", night("2026-12-18", [makePlace({ id: 9, spotId: 9, level: "NO" })]))
    expect(action).toEqual({
      kind: "forecast",
      rows: [],
      empty: { title: "구름이 많은 밤이에요", detail: "갈 수 있는 곳이 모두 흐려요" },
      appHref: "/s/9/2026-12-18",
    })
  })

  it("추천을 불러오지 못했거나 다른 밤의 추천이면 그렇다고 한다", () => {
    expect(forecastAction("2026-12-18", null)).toEqual({ kind: "missing" })
    expect(forecastAction("2026-12-18", night("2026-12-19", []))).toEqual({ kind: "missing" })
  })
})

describe("예보가 닿지 않는 밤", () => {
  const spots = [spot(1, "밝은 곳"), spot(2, "어두운 곳"), spot(3, "천문대", "FACILITY"), spot(4, "모르는 곳"), spot(5, "가장 어두운 곳")]
  const skies = new Map<number, SpotSky | undefined>([
    [1, { skyClass: "RURAL", skyRank: 40, skyBrightness: 5 }],
    [2, { skyClass: "DARK", skyRank: 3, skyBrightness: 1.6 }],
    [3, { skyClass: "DARK", skyRank: 1, skyBrightness: 1 }],
    [4, undefined],
    [5, { skyClass: "DARK", skyRank: 1, skyBrightness: 1.4 }],
  ])

  it("예보가 그 밤까지 닿기 시작하는 날은 그 밤의 6일 전이다", () => {
    expect(forecastFrom("2027-01-03")).toBe("2026-12-28")
  })

  it("열린 관측지를 하늘이 어두운 순서로 놓고 예보가 나오는 날을 적는다", () => {
    expect(darkAction(quadrantids, "2026-12-15", spots, skies, [], 3)).toEqual({
      kind: "dark",
      rows: [
        { href: "/s/5", name: "가장 어두운 곳", sub: "은하수가 잘 보이는 하늘 · 어두운 하늘 상위 1%" },
        { href: "/s/2", name: "어두운 곳", sub: "은하수가 잘 보이는 하늘 · 어두운 하늘 상위 3%" },
        { href: "/s/1", name: "밝은 곳", sub: "은하수가 보이는 하늘 · 어두운 하늘 상위 40%" },
      ],
      forecastFrom: "2026-12-28",
    })
  })

  it("오늘 밤 길이 막힌 명소는 그 밤에도 막혀 있으면 뺀다", () => {
    const closed = [
      { spotId: 5, closedFrom: "2026-11-15", closedUntil: "2027-04-15" },
      { spotId: 2, closedFrom: "2026-12-01", closedUntil: "2026-12-31" },
    ]
    const action = darkAction(quadrantids, "2026-12-15", spots, skies, closed, 3)
    expect(action.kind === "dark" ? action.rows.map((row) => row.href) : []).toEqual(["/s/2", "/s/1"])
  })

  it("명소를 불러오지 못하면 그렇다고 한다", () => {
    expect(darkAction(quadrantids, "2026-12-15", null, null)).toEqual({ kind: "missing" })
  })
})

describe("현상 페이지의 제목과 설명", () => {
  it("검색하는 말로 제목을 짓고 설명은 본문의 말로 만든다", () => {
    expect(eventTitle(quadrantids)).toBe("사분의자리 유성우 2027: 언제 어디서 볼까 | 별볼일")
    expect(eventDescription(quadrantids)).toBe(
      "사분의자리 유성우는 1월 3일 일요일 밤부터 4일 새벽까지 봐요. 유성이 나오는 쪽은 밤 12시 50분에 떠요. 달은 그믐달이에요. 이상적인 하늘에서 시간당 80개예요. 예보가 나오면 그날 밤 맑을 곳을 순서대로 알려 드려요.",
    )
  })

  it("대표 주소와 미리보기 카드를 달고, 지난 현상과 불러오지 못한 때는 색인하지 않는다", () => {
    const meta = eventPageMetadata("2027-quadrantids", { kind: "upcoming", item: quadrantids })
    expect(meta.alternates).toEqual({ canonical: "/events/2027-quadrantids" })
    expect(meta.robots).toBeUndefined()
    expect(meta.openGraph?.images).toEqual([
      { url: "/og/events/2027-quadrantids", width: 1200, height: 630, alt: "사분의자리 유성우 2027: 언제 어디서 볼까", type: "image/png" },
    ])
    expect(eventPageMetadata("2026-geminids", { kind: "past", next: null }).robots).toEqual({ index: false })
    expect(eventPageMetadata("2027-quadrantids", null).robots).toEqual({ index: false })
  })

  it("현상 모음은 밤의 순서로 줄을 만들고 설명에 셋까지 적는다", () => {
    expect(eventListItems(list)[0]).toEqual({
      href: "/events/2027-quadrantids",
      name: "사분의자리 유성우",
      sub: "2027년 1월 3일 일요일 밤 · 이상적인 하늘에서 시간당 80개",
    })
    expect(eventsIndexMeta(list).description).toBe(
      "사분의자리 유성우는 1월 3일 밤, 페르세우스자리 유성우는 8월 13일 밤, 쌍둥이자리 유성우는 12월 14일 밤이에요. 언제 어디서 보면 좋은지 알려 드려요.",
    )
    expect(eventListItems(null)).toEqual([])
  })
})
