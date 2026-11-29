import { describe, expect, it } from "vitest"
import { MOON_SHAPES, appendReports, isMoonStage, moonLabel, unwrapProfile } from "./profile"
import type { SpotReport } from "./reports"

const report = (reportId: number): SpotReport => ({ reportId, nightDate: "2026-11-27", nickname: "별지기", outcome: "CLEAR", conditions: [], text: null, media: [] })

describe("moonLabel", () => {
  it("몇 밤인지 알면 그 수를 적는다", () => {
    expect(moonLabel("HALF", 8)).toBe("다녀온 밤 8")
    expect(moonLabel("FULL", 31)).toBe("다녀온 밤 31")
  })
  it("단계만 알면 서버가 정한 경계(1, 5, 15, 30밤)의 범위를 적는다", () => {
    expect(moonLabel("CRESCENT")).toBe("다녀온 밤 1~4")
    expect(moonLabel("HALF")).toBe("다녀온 밤 5~14")
    expect(moonLabel("GIBBOUS")).toBe("다녀온 밤 15~29")
    expect(moonLabel("FULL")).toBe("다녀온 밤 30 이상")
    expect(moonLabel("NEW")).toBe("아직 다녀온 밤이 없어요")
  })
})

describe("MOON_SHAPES", () => {
  it("단계가 오를수록 밝은 면이 늘어난다", () => {
    const fractions = (["NEW", "CRESCENT", "HALF", "GIBBOUS", "FULL"] as const).map((stage) => MOON_SHAPES[stage].fraction)
    expect(fractions).toEqual([...fractions].sort((a, b) => a - b))
    expect(new Set(fractions).size).toBe(5)
    expect(fractions[0]).toBe(0)
    expect(fractions[4]).toBe(1)
  })
})

describe("isMoonStage", () => {
  it("모르는 단계는 거른다", () => {
    expect(isMoonStage("HALF")).toBe(true)
    expect(isMoonStage("SUPER")).toBe(false)
    expect(isMoonStage(undefined)).toBe(false)
  })
})

describe("unwrapProfile", () => {
  const data = { memberId: 7, nickname: "별지기", moon: "HALF", nights: 8, photos: 12, page: 0, size: 20, hasNext: false, reports: [report(1)] }
  it("data를 꺼낸다", () => {
    expect(unwrapProfile({ success: true, data })?.nights).toBe(8)
  })
  it("모양이 다르면 null이다", () => {
    expect(unwrapProfile({ data: { ...data, reports: null } })).toBeNull()
    expect(unwrapProfile({ data: { ...data, memberId: "7" } })).toBeNull()
    expect(unwrapProfile(null)).toBeNull()
  })
  it("모르는 달 단계는 빈 달로 그린다", () => {
    expect(unwrapProfile({ data: { ...data, moon: "SUPER" } })?.moon).toBe("NEW")
  })
})

describe("appendReports", () => {
  it("쪽 사이에 밀려 겹친 후기는 한 번만 둔다", () => {
    expect(appendReports([report(3), report(2)], [report(2), report(1)]).map((item) => item.reportId)).toEqual([3, 2, 1])
  })
})
