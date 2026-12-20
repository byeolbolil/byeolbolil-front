import { describe, expect, it } from "vitest"
import {
  afterArrival,
  departIso,
  estimateTravelMinutes,
  gotWorse,
  kstIso,
  offersAlternatives,
  planFailureText,
  planFor,
  planNightPlace,
  planPlaceBody,
  plannedDepartLine,
  plusMinutes,
  tonightOf,
  unwrapPlan,
  unwrapPlanDetail,
  unwrapPlanList,
} from "./plans"
import type { NightHour } from "./types"
import type { WeekNight } from "./week"

function hour(time: string, dark: boolean, clear: boolean, cloudCover = clear ? 5 : 80): NightHour {
  return {
    time,
    dark,
    clear,
    cloudCover,
    cloudCoverLow: 0,
    cloudCoverMid: 0,
    cloudCoverHigh: cloudCover,
    relativeHumidity: 60,
    moonUp: false,
    score: clear ? 80 : 10,
  }
}

const HOURS: NightHour[] = [
  hour("2026-11-28T18:00:00+09:00", false, true),
  hour("2026-11-28T19:00:00+09:00", true, true),
  hour("2026-11-28T20:00:00+09:00", true, true),
  hour("2026-11-28T21:00:00+09:00", true, false),
  hour("2026-11-28T22:00:00+09:00", true, false),
  hour("2026-11-28T23:00:00+09:00", true, true),
  hour("2026-11-29T00:00:00+09:00", true, true),
  hour("2026-11-29T01:00:00+09:00", false, true),
]

const NIGHT = {
  date: "2026-11-28",
  level: "GOOD",
  pattern: "CLEAR_ALL_NIGHT",
  notes: [],
  bestWindow: { start: "2026-11-28T23:00:00+09:00", end: "2026-11-29T01:00:00+09:00", hours: 2 },
  moonBrightness: 0.2,
  moon: { rise: "2026-11-28T22:30:00+09:00", set: "2026-11-28T12:00:00+09:00" },
  hours: HOURS,
}

const RAW_PLAN = {
  id: 7,
  date: "2026-11-28",
  status: "PLANNED",
  place: { type: "SPOT", spotId: 2, name: "평창 육백마지기", latitude: 37.4087, longitude: 128.5104 },
  origin: { latitude: 37.55, longitude: 126.91, name: "마포구 근처" },
  travelMinutes: 178,
  departAt: "19:52",
  night: NIGHT,
  lastToldLevel: "STRONG",
}

const envelope = (data: unknown) => ({ success: true, status: 200, message: "", data })

describe("응답 읽기", () => {
  it("계획 하나의 값을 그대로 옮기고, 모르는 값은 버린다", () => {
    const plan = unwrapPlan(envelope({ ...RAW_PLAN, lastToldLevel: "WHAT", feedback: { went: true, matched: false, reasons: ["CLOUD", "X"] } }))
    expect(plan.place).toEqual({ type: "SPOT", spotId: 2, name: "평창 육백마지기", latitude: 37.4087, longitude: 128.5104 })
    expect(plan.origin?.name).toBe("마포구 근처")
    expect(plan.departAt).toBe("19:52")
    expect(plan.night?.level).toBe("GOOD")
    expect(plan.lastToldLevel).toBeUndefined()
    expect(plan.feedback).toEqual({ went: true, matched: false, reasons: ["CLOUD"] })
  })
  it("등급이나 시간 칸이 없는 밤은 없는 밤으로 본다", () => {
    expect(unwrapPlan(envelope({ ...RAW_PLAN, night: { date: "2026-11-28" } })).night).toBeUndefined()
  })
  it("실패한 봉투나 장소가 없는 계획은 받지 않는다", () => {
    expect(() => unwrapPlan({ success: false, data: RAW_PLAN })).toThrow()
    expect(() => unwrapPlan(envelope({ ...RAW_PLAN, place: null }))).toThrow()
  })
  it("목록은 가까운 밤부터 놓고 읽을 수 없는 항목은 뺀다", () => {
    const list = unwrapPlanList(
      envelope({
        plans: [{ ...RAW_PLAN, id: 9, date: "2026-11-30" }, RAW_PLAN, { id: 3 }],
        feedbackDue: [{ ...RAW_PLAN, id: 2, date: "2026-11-27", status: "PAST", night: undefined }],
      }),
    )
    expect(list.plans.map((plan) => plan.id)).toEqual([7, 9])
    expect(list.feedbackDue.map((plan) => plan.status)).toEqual(["PAST"])
  })
  it("다른 곳은 세 곳까지만, 다른 밤은 날짜와 등급이 있는 것만 받는다", () => {
    const place = (id: number) => ({ type: "SPOT", id, spotId: id, name: `곳 ${id}`, latitude: 37, longitude: 128, level: "STRONG", pattern: "CLEAR_ALL_NIGHT", travel: { minutes: 60, distanceKm: 50 } })
    const detail = unwrapPlanDetail(
      envelope({
        ...RAW_PLAN,
        alternatives: { nights: [{ date: "2026-11-29", level: "STRONG" }, { date: "2026-11-30" }], places: [place(1), place(2), place(3), place(4), { name: "좌표 없음" }] },
      }),
    )
    expect(detail.alternatives.nights).toEqual([{ date: "2026-11-29", level: "STRONG" }])
    expect(detail.alternatives.places.map((item) => item.name)).toEqual(["곳 1", "곳 2", "곳 3"])
  })
})

describe("planFor", () => {
  const plans = [unwrapPlan(envelope(RAW_PLAN)), unwrapPlan(envelope({ ...RAW_PLAN, id: 8, place: { type: "POINT", name: "고른 위치", latitude: 37.123456, longitude: 128.654321 } }))]
  it("명소는 명소 ID와 밤으로 찾는다", () => {
    expect(planFor(plans, { spotId: 2, latitude: 0, longitude: 0 }, "2026-11-28")?.id).toBe(7)
    expect(planFor(plans, { spotId: 2, latitude: 37.4087, longitude: 128.5104 }, "2026-11-29")).toBeNull()
  })
  it("명소가 아닌 곳은 10m 안의 좌표로 찾는다", () => {
    expect(planFor(plans, { latitude: 37.12346, longitude: 128.65432 }, "2026-11-28")?.id).toBe(8)
    expect(planFor(plans, { latitude: 37.124, longitude: 128.654321 }, "2026-11-28")).toBeNull()
  })
})

describe("planPlaceBody", () => {
  it("명소는 ID만, 그 밖의 곳은 줄인 좌표와 이름을 보낸다", () => {
    expect(planPlaceBody({ spotId: 2, latitude: 37.4, longitude: 128.5, name: "평창" })).toEqual({ spotId: 2 })
    expect(planPlaceBody({ latitude: 37.1234567, longitude: 128.7654321, name: "고른 위치" })).toEqual({ latitude: 37.12346, longitude: 128.76543, name: "고른 위치" })
  })
})

describe("장소의 하늘 밝기", () => {
  it("이번 주 응답의 장소처럼 읽어 장소 카드로 넘긴다", () => {
    const plan = unwrapPlan(envelope({ ...RAW_PLAN, place: { ...RAW_PLAN.place, skyBrightness: 0.21, skyClass: "DARK", skyRank: 9, skyGrade: "DARKER" } }))
    expect(plan.place).toMatchObject({ skyBrightness: 0.21, skyClass: "DARK", skyRank: 9, skyGrade: "DARKER" })
    expect(planNightPlace(plan)).toMatchObject({ skyBrightness: 0.21, skyClass: "DARK", skyRank: 9, skyGrade: "DARKER" })
  })
  it("값이 없거나 모르는 값이면 빼서 모르는 하늘로 남긴다", () => {
    const plan = unwrapPlan(envelope({ ...RAW_PLAN, place: { ...RAW_PLAN.place, skyBrightness: "0.2", skyClass: "MOONLIT", skyRank: 0 } }))
    const place = planNightPlace(plan)
    expect(place && "skyBrightness" in place).toBe(false)
    expect(place && "skyClass" in place).toBe(false)
    expect(place && "skyRank" in place).toBe(false)
  })
})

describe("planFailureText", () => {
  it("서버가 화면에 보일 말을 준 400은 그대로 쓴다", () => {
    expect(planFailureText(400, "지금은 한국 안의 위치만 볼 수 있어요.")).toBe("지금은 한국 안의 위치만 볼 수 있어요.")
  })
  it("그 밖의 400은 날짜, 409는 이미 있는 계획, 404는 계획할 수 없는 곳으로 본다", () => {
    expect(planFailureText(400, "유효성 검사에 실패하였습니다.")).toContain("7일 안의 밤")
    expect(planFailureText(409, "")).toBe("이날 밤에는 이미 세운 계획이 있어요.")
    expect(planFailureText(404, "관측지를 찾을 수 없습니다.")).toContain("계획할 수 없어요")
    expect(planFailureText(0, "")).toContain("잠시 뒤에")
  })
})

describe("planNightPlace", () => {
  it("밤의 평가를 장소 카드의 모양으로 옮기고, 평가가 없으면 null", () => {
    const plan = unwrapPlan(envelope(RAW_PLAN))
    const place = planNightPlace(plan)
    expect(place).toMatchObject({ spotId: 2, name: "평창 육백마지기", level: "GOOD", hours: HOURS })
    expect(planNightPlace({ ...plan, night: undefined })).toBeNull()
  })
})

describe("시각", () => {
  it("한국 시간으로 적고 초는 버린다", () => {
    expect(kstIso(Date.parse("2026-11-28T12:40:31Z"))).toBe("2026-11-28T21:40:00+09:00")
  })
  it("새벽 4시 전은 전날 밤이다", () => {
    expect(tonightOf(Date.parse("2026-11-28T18:59:00Z"))).toBe("2026-11-28")
    expect(tonightOf(Date.parse("2026-11-28T19:00:00Z"))).toBe("2026-11-29")
  })
  it("정오 전의 출발 시각은 다음 날 새벽이다", () => {
    expect(departIso("2026-11-28", "19:52")).toBe("2026-11-28T19:52:00+09:00")
    expect(departIso("2026-11-28", "01:05")).toBe("2026-11-29T01:05:00+09:00")
    expect(plusMinutes("2026-11-28T23:30:00+09:00", 45)).toBe("2026-11-29T00:15:00+09:00")
  })
  it("이동 시간은 직선거리의 1.3배를 시속 60km로 어림한다", () => {
    // 위도 1도는 약 111km. 111 × 1.3 / 60 × 60 ≈ 144분
    expect(estimateTravelMinutes({ lat: 37, lon: 128 }, { lat: 38, lon: 128 })).toBeGreaterThanOrEqual(143)
    expect(estimateTravelMinutes({ lat: 37, lon: 128 }, { lat: 38, lon: 128 })).toBeLessThanOrEqual(146)
    expect(estimateTravelMinutes({ lat: 37, lon: 128 }, { lat: 37, lon: 128 })).toBe(0)
  })
})

describe("afterArrival", () => {
  const night = NIGHT as unknown as WeekNight
  it("도착 시각을 모르면 밤의 처음부터 시각 순서로 적는다", () => {
    const items = afterArrival(night, null)
    expect(items.map((item) => [item.time.slice(11, 16), item.kind])).toEqual([
      ["19:00", "dark"],
      ["21:00", "cloud"],
      ["22:30", "moonrise"],
      ["23:00", "clear"],
      ["01:00", "light"],
    ])
  })
  it("도착한 뒤의 일만 남기고 맨 앞에 도착할 때의 하늘을 적는다", () => {
    const items = afterArrival(night, "2026-11-28T21:30:00+09:00")
    expect(items[0]).toEqual({ time: "2026-11-28T21:30:00+09:00", kind: "arrive", title: "도착", detail: "구름 많음" })
    expect(items.slice(1).map((item) => item.kind)).toEqual(["moonrise", "clear", "light"])
  })
  it("어두워지기 전에 닿으면 아직 밝다고 적는다", () => {
    expect(afterArrival(night, "2026-11-28T18:20:00+09:00")[0].detail).toBe("아직 밝아요")
  })
  it("은하수 중심과 그 밤의 현상도 넣는다", () => {
    const items = afterArrival(
      {
        ...night,
        milkyWay: { visible: [{ start: "2026-11-28T19:10:00+09:00", end: "2026-11-28T20:20:00+09:00" }] },
        events: [{ type: "METEOR_SHOWER", name: "쌍둥이자리 유성우", peak: "2026-11-29T00:30:00+09:00", visible: [{ start: "2026-11-28T19:30:00+09:00", end: "2026-11-29T01:00:00+09:00" }] }],
      } as unknown as WeekNight,
      null,
    )
    const kinds = items.map((item) => `${item.time.slice(11, 16)} ${item.kind} ${item.detail ?? ""}`.trim())
    expect(kinds).toContain("19:10 milkyway")
    expect(kinds).toContain("20:20 milkyway-end")
    expect(kinds).toContain("19:30 event 유성이 나오는 쪽이 떠요")
    expect(kinds).toContain("00:30 event 유성이 가장 많이 떨어지는 때예요")
  })
  it("시간 칸이 없으면 아무것도 적지 않는다", () => {
    expect(afterArrival({ ...night, hours: [] }, null)).toEqual([])
  })
})

describe("다른 밤과 곳", () => {
  const base = unwrapPlanDetail(envelope({ ...RAW_PLAN, alternatives: { nights: [{ date: "2026-11-29", level: "STRONG" }], places: [] } }))
  const withLevel = (level: "STRONG" | "GOOD", lastToldLevel?: "STRONG" | "GOOD"): typeof base => ({
    ...base,
    night: { ...(base.night as WeekNight), level },
    lastToldLevel,
  })
  it("가장 좋은 등급이 아니거나 나빠졌으면 보여 준다", () => {
    expect(offersAlternatives(withLevel("GOOD"))).toBe(true)
    expect(offersAlternatives(withLevel("STRONG"))).toBe(false)
    expect(gotWorse(withLevel("GOOD", "STRONG"))).toBe(true)
    expect(gotWorse(withLevel("GOOD", "GOOD"))).toBe(false)
  })
  it("예보가 없거나 길이 막혔으면 보여 주고, 보여 줄 것이 없으면 감춘다", () => {
    expect(offersAlternatives({ ...base, night: undefined })).toBe(true)
    expect(offersAlternatives({ ...withLevel("STRONG"), closed: true })).toBe(true)
    expect(offersAlternatives({ ...withLevel("GOOD"), alternatives: { nights: [], places: [] } })).toBe(false)
  })
})

describe("plannedDepartLine", () => {
  it("떠날 시각을 알면 그 시각에 쯤을 붙여 적는다", () => {
    expect(plannedDepartLine({ departAt: "21:00" })).toBe("밤 9시쯤 떠나요")
    expect(plannedDepartLine({ departAt: "19:30" })).toBe("저녁 7시 30분쯤 떠나요")
  })
  it("떠날 시각이 없으면 적지 않는다", () => {
    expect(plannedDepartLine({})).toBeNull()
    expect(plannedDepartLine({ departAt: "" })).toBeNull()
  })
})
