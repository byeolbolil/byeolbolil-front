import { describe, expect, it } from "vitest"
import {
  conditionsText,
  defaultReportNight,
  myReportOn,
  pastNightName,
  reportableNights,
  reportDateText,
  reviewList,
  reviewSummary,
  unwrapReports,
  type SpotReports,
} from "./reports"

const REPORTS: SpotReports = {
  spotId: 1,
  total: 2,
  counts: { CLEAR: 1, PARTLY: 0, CLOUDED: 1, NO_ACCESS: 0 },
  recent: [],
  mine: [
    { reportId: 3, nightDate: "2026-11-27", nickname: "별지기", outcome: "CLEAR", conditions: ["STREETLIGHTS"], text: null, media: [] },
    { reportId: 2, nightDate: "2026-11-25", nickname: "별지기", outcome: "CLOUDED", conditions: [], text: null, media: [] },
  ],
}

describe("reportableNights", () => {
  it("오늘 밤부터 7일 전 밤까지 여덟 밤을 늦은 밤부터 준다", () => {
    const nights = reportableNights("2026-11-28")
    expect(nights).toHaveLength(8)
    expect(nights[0]).toBe("2026-11-28")
    expect(nights[7]).toBe("2026-11-21")
  })

  it("달이 바뀌어도 날짜를 바르게 센다", () => {
    expect(reportableNights("2026-12-02").slice(2, 4)).toEqual(["2026-11-30", "2026-11-29"])
  })
})

describe("defaultReportNight", () => {
  it("낮에 열면 어젯밤이다", () => {
    expect(defaultReportNight("2026-11-28", 4)).toBe("2026-11-27")
    expect(defaultReportNight("2026-11-28", 17)).toBe("2026-11-27")
  })

  it("저녁 6시부터 새벽 4시 전까지는 오늘 밤이다", () => {
    expect(defaultReportNight("2026-11-28", 18)).toBe("2026-11-28")
    expect(defaultReportNight("2026-11-28", 23)).toBe("2026-11-28")
    // 새벽 3시의 오늘 밤은 서버가 지난 저녁의 밤으로 정해 준다
    expect(defaultReportNight("2026-11-28", 3)).toBe("2026-11-28")
  })
})

describe("pastNightName", () => {
  it("오늘 밤과 어젯밤은 이름으로, 그 앞은 날짜와 요일로 부른다", () => {
    expect(pastNightName("2026-11-28", "2026-11-28")).toBe("오늘 밤")
    expect(pastNightName("2026-11-27", "2026-11-28")).toBe("어젯밤")
    expect(pastNightName("2026-11-25", "2026-11-28")).toBe("11/25 (수)")
  })
})

describe("reportDateText", () => {
  it("최근 일주일은 밤의 이름이나 날짜와 요일이다", () => {
    expect(reportDateText("2026-11-28", "2026-11-28")).toBe("오늘 밤")
    expect(reportDateText("2026-11-27", "2026-11-28")).toBe("어젯밤")
    expect(reportDateText("2026-11-22", "2026-11-28")).toBe("11/22 (일)")
  })
  it("일주일부터 반년 전까지는 달과 날이다", () => {
    expect(reportDateText("2026-11-21", "2026-11-28")).toBe("11월 21일")
    expect(reportDateText("2026-06-02", "2026-11-28")).toBe("6월 2일")
  })
  it("반년이 넘으면 해와 달만 적는다", () => {
    expect(reportDateText("2026-06-01", "2026-11-28")).toBe("2026년 6월")
    expect(reportDateText("2023-08-12", "2026-11-28")).toBe("2023년 8월")
  })
})

describe("reviewSummary", () => {
  const photo = (mediaId: number, hidden = false) => ({
    mediaId,
    kind: "PHOTO" as const,
    url: `u${mediaId}`,
    thumbUrl: `t${mediaId}`,
    contentType: "image/jpeg",
    width: 1,
    height: 1,
    durationSeconds: null,
    shot: null,
    gear: null,
    hidden,
  })
  it("최근 후기의 가려지지 않은 작은 사진을 세 장까지 고르고 가장 최근 후기를 준다", () => {
    const reports: SpotReports = {
      ...REPORTS,
      recent: [
        { ...REPORTS.mine[0], reportId: 9, media: [photo(1), photo(2, true)] },
        { ...REPORTS.mine[1], reportId: 8, media: [photo(3), photo(4), photo(5)] },
      ],
    }
    const summary = reviewSummary(reports)
    expect(summary.thumbUrls).toEqual(["t1", "t3", "t4"])
    expect(summary.latest?.reportId).toBe(9)
  })
  it("후기가 없으면 비어 있다", () => {
    expect(reviewSummary({ ...REPORTS, recent: [] })).toEqual({ thumbUrls: [], latest: null })
  })
})

describe("reviewList", () => {
  it("다녀온 밤이 늦은 것부터이고 내 후기는 내 것으로 바꿔 표시한다", () => {
    const other = { reportId: 7, nightDate: "2026-11-26", nickname: "나그네", outcome: "PARTLY" as const, conditions: [], text: null, media: [] }
    const publicMine = { ...REPORTS.mine[0], text: null }
    const rows = reviewList({ ...REPORTS, recent: [publicMine, other], mine: [{ ...REPORTS.mine[0], text: "내 글" }, REPORTS.mine[1]] })
    expect(rows.map((row) => [row.report.reportId, row.mine])).toEqual([
      [3, true],
      [7, false],
      [2, true],
    ])
    expect(rows[0].report.text).toBe("내 글")
  })
})

describe("myReportOn", () => {
  it("그 밤에 내가 남긴 후기를 찾는다", () => {
    expect(myReportOn(REPORTS, "2026-11-27")?.reportId).toBe(3)
    expect(myReportOn(REPORTS, "2026-11-26")).toBeNull()
    expect(myReportOn(null, "2026-11-27")).toBeNull()
  })
})

describe("conditionsText", () => {
  it("현장 사정을 문구로 잇는다", () => {
    expect(conditionsText(["STREETLIGHTS", "ICY_ROAD"])).toBe("가로등이 켜져 있었어요, 길이 얼었어요")
    expect(conditionsText([])).toBe("")
  })
})

describe("unwrapReports", () => {
  it("공통 응답의 data를 꺼낸다", () => {
    expect(unwrapReports({ success: true, data: REPORTS })).toEqual(REPORTS)
  })

  it("모양이 다르면 null이다", () => {
    expect(unwrapReports({ success: false, status: 400, message: "x" })).toBeNull()
    expect(unwrapReports(null)).toBeNull()
    expect(unwrapReports({ data: { recent: [] } })).toBeNull()
  })
})
