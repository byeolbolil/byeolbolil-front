import { describe, expect, it } from "vitest"
import { unwrapMoon, unwrapNight, unwrapNightSummary } from "./api"
import {
  eventFact,
  eventNames,
  eventsUrl,
  knownEvents,
  knownMilkyWay,
  milkyWayFact,
  nextNotice,
  unwrapEvents,
  zhrText,
  type SkyEvent,
  type UpcomingEvent,
} from "./sky-events"
import { unwrapWeek } from "./week"

// 서울에서 본 값. 백엔드 SkyEventsApiTest가 고정한 응답과 같다
const GEMINIDS: SkyEvent = {
  id: "2026-geminids",
  type: "METEOR_SHOWER",
  name: "쌍둥이자리 유성우",
  peak: "2026-12-14T23:00:00+09:00",
  zhr: 150,
  visible: [{ start: "2026-12-14T19:32:00+09:00", end: "2026-12-15T06:05:00+09:00" }],
  moonless: [{ start: "2026-12-14T21:52:00+09:00", end: "2026-12-15T06:05:00+09:00" }],
}

const SUMMER = {
  visible: [{ start: "2026-07-14T21:43:00+09:00", end: "2026-07-15T01:57:00+09:00" }],
  moonless: [{ start: "2026-07-14T21:43:00+09:00", end: "2026-07-15T01:57:00+09:00" }],
}

const envelope = (data: unknown) => ({ success: true, status: 200, data })

describe("응답 검사", () => {
  it("은하수는 보이는 구간이 있어야 받는다", () => {
    expect(knownMilkyWay(SUMMER)).toEqual(SUMMER)
    expect(knownMilkyWay({ visible: [], moonless: [] })).toBeUndefined()
    expect(knownMilkyWay("x")).toBeUndefined()
    // 모양이 틀린 구간은 버린다
    expect(knownMilkyWay({ visible: [{ start: 1 }, SUMMER.visible[0]] })).toEqual({ visible: SUMMER.visible, moonless: [] })
  })

  it("모르는 종류와 이름이 없는 현상은 버린다", () => {
    expect(knownEvents([GEMINIDS, { ...GEMINIDS, type: "COMET" }, { id: "x" }])).toEqual([GEMINIDS])
    expect(knownEvents(undefined)).toEqual([])
  })

  it("밤 추천의 장소에 은하수와 현상을 싣고, 모양이 틀리면 뺀다", () => {
    const place = { name: "가", latitude: 37, longitude: 128, notes: [], hours: [] }
    const night = unwrapNight(
      envelope({
        date: "2026-12-14",
        criteria: {},
        places: [
          { ...place, milkyWay: SUMMER, events: [GEMINIDS] },
          { ...place, milkyWay: { visible: [] }, events: [{ id: 1 }] },
        ],
      }),
    )
    expect(night.places[0].milkyWay).toEqual(SUMMER)
    expect(night.places[0].events).toEqual([GEMINIDS])
    expect(night.places[1]).not.toHaveProperty("milkyWay")
    expect(night.places[1]).not.toHaveProperty("events")
  })

  it("밤 요약의 밤마다 현상 이름을 받는다", () => {
    const summary = unwrapNightSummary(
      envelope({
        startDate: "2026-12-08",
        nights: [
          { date: "2026-12-13", level: "NO" },
          { date: "2026-12-14", level: "STRONG", events: [{ id: "2026-geminids", type: "METEOR_SHOWER", name: "쌍둥이자리 유성우", peak: "2026-12-14T23:00:00+09:00", zhr: 150 }] },
        ],
      }),
    )
    expect(summary.nights[0]).not.toHaveProperty("events")
    expect(summary.nights[1].events?.map((event) => event.id)).toEqual(["2026-geminids"])
  })

  it("이번 주와 달력의 밤에도 은하수와 현상이 붙고, 달력은 다시 보이는 날을 받는다", () => {
    const week = unwrapWeek(
      envelope({
        startDate: "2026-07-14",
        dates: ["2026-07-14"],
        places: [{ latitude: 37, longitude: 127, nights: [{ date: "2026-07-14", level: "STRONG", hours: [], milkyWay: SUMMER }] }],
      }),
    )
    expect(week.places[0].nights[0].milkyWay).toEqual(SUMMER)

    const moon = unwrapMoon(
      envelope({
        startDate: "2026-12-08",
        milkyWayNextDate: "2027-02-08",
        nights: [{ date: "2026-12-14", moon: { illuminatedFraction: 0.25, waxing: true }, moonless: [], events: [GEMINIDS] }],
      }),
    )
    expect(moon.milkyWayNextDate).toBe("2027-02-08")
    expect(moon.nights[0].events).toEqual([GEMINIDS])
    expect(moon.nights[0]).not.toHaveProperty("milkyWay")
  })

  it("다가오는 현상은 밤과 예보 범위를 함께 받는다", () => {
    const events = unwrapEvents(
      envelope({ startDate: "2026-12-08", events: [{ night: "2026-12-14", withinForecast: true, event: GEMINIDS }, { night: 3 }] }),
    )
    expect(events).toEqual([{ night: "2026-12-14", withinForecast: true, event: GEMINIDS }])
    expect(() => unwrapEvents({ success: false })).toThrow()
  })

  it("위치가 있으면 소수 다섯째 자리까지 보낸다", () => {
    expect(eventsUrl(null)).toBe("/api/v1/recommendations/events")
    expect(eventsUrl({ lat: 37.5665123, lon: 126.978 })).toBe("/api/v1/recommendations/events?lat=37.56651&lon=126.97800")
  })
})

describe("은하수 줄", () => {
  it("달 없이 보이는 밤은 보이는 시간만 적는다", () => {
    expect(milkyWayFact({ skyBrightness: 1, milkyWay: SUMMER })).toEqual({
      title: "은하수 보여요",
      detail: "밤 9시 43분 – 새벽 1시 57분",
    })
  })

  it("달이 내내 떠 있으면 그렇다고 적고, 일부만 없으면 달 없는 시간을 적는다", () => {
    expect(milkyWayFact({ milkyWay: { visible: SUMMER.visible, moonless: [] } })?.detail).toBe("밤 9시 43분 – 새벽 1시 57분, 달과 함께")
    expect(
      milkyWayFact({
        milkyWay: { visible: SUMMER.visible, moonless: [{ start: "2026-07-14T23:10:00+09:00", end: "2026-07-15T01:57:00+09:00" }] },
      })?.detail,
    ).toBe("달 없이는 밤 11시 10분 – 새벽 1시 57분")
  })

  it("뜨지 않는 철에는 다시 보이는 밤을 적는다", () => {
    expect(milkyWayFact({ skyBrightness: 1 }, "2027-02-08")).toEqual({ title: "은하수 철이 아니에요", detail: "2월 8일 밤부터 다시 떠요" })
    expect(milkyWayFact({}, null)?.detail).toBe("이 철에는 밤에 뜨지 않아요")
  })

  it("하늘이 밝아 은하수가 보이지 않는 곳에서는 줄을 숨긴다", () => {
    expect(milkyWayFact({ skyBrightness: 10, milkyWay: SUMMER })).toBeNull()
    expect(milkyWayFact({ skyBrightness: 9.9, milkyWay: SUMMER })).not.toBeNull()
  })
})

describe("현상 줄", () => {
  it("유성우는 유성이 나오는 쪽이 뜨는 때와 달이 지는 때를 적는다", () => {
    expect(eventFact(GEMINIDS)).toEqual({
      title: "쌍둥이자리 유성우",
      detail: "저녁 7시 32분부터 떠요, 달 지는 밤 9시 52분부터 더 잘 보여요",
    })
    expect(eventFact({ ...GEMINIDS, moonless: GEMINIDS.visible }).detail).toBe("저녁 7시 32분부터 떠요")
    expect(eventFact({ ...GEMINIDS, moonless: [] }).detail).toBe("저녁 7시 32분부터 떠요, 달과 함께")
    expect(eventFact({ ...GEMINIDS, visible: [], moonless: [] }).detail).toBe("여기서는 유성이 나오는 쪽이 낮아요")
  })

  it("월식은 달이 떠 있는 동안을 적는다", () => {
    const eclipse: SkyEvent = { id: "e", type: "LUNAR_ECLIPSE", name: "개기월식", peak: "2026-03-03T20:33:00+09:00" }
    expect(eventFact({ ...eclipse, visible: [{ start: "2026-03-03T18:49:00+09:00", end: "2026-03-03T22:17:00+09:00" }] }).detail).toBe(
      "저녁 6시 49분 – 밤 10시 17분 보여요",
    )
    expect(eventFact({ ...eclipse, visible: [] }).detail).toBe("여기서는 달이 진 뒤라 안 보여요")
  })

  it("ZHR은 이상적인 하늘의 값이라고 적는다", () => {
    expect(zhrText(150)).toBe("이상적인 하늘에서 시간당 150개")
    expect(zhrText(undefined)).toBe("")
  })

  it("날짜 칸에 붙일 이름은 현상이 있는 밤에만 있다", () => {
    const names = eventNames([{ date: "2026-12-13" }, { date: "2026-12-14", events: [GEMINIDS] }, { date: "2026-12-15", events: [] }])
    expect([...names.entries()]).toEqual([["2026-12-14", ["쌍둥이자리 유성우"]]])
  })
})

describe("목록 화면의 안내", () => {
  const upcoming = (night: string): UpcomingEvent => ({ night, withinForecast: false, event: GEMINIDS })

  it("두 주 안의 첫 현상만 알린다", () => {
    expect(nextNotice([upcoming("2026-12-14")], "2026-12-01")?.night).toBe("2026-12-14")
    expect(nextNotice([upcoming("2026-12-14")], "2026-11-30")).toBeNull()
    expect(nextNotice([], "2026-12-01")).toBeNull()
  })
})
