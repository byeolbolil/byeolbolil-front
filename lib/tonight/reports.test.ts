import { describe, expect, it } from "vitest"
import {
  conditionsText,
  defaultReportNight,
  myReportOn,
  isReportableNight,
  nightOfShot,
  pastNightName,
  quickNights,
  reportDateText,
  reportPostedText,
  reportWhenText,
  seoulDateOf,
  hiddenReviewCount,
  isOwnAdjacent,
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

describe("quickNights", () => {
  it("오늘 밤과 어젯밤이다. 달이 바뀌어도 날짜를 바르게 센다", () => {
    expect(quickNights("2026-11-28")).toEqual(["2026-11-28", "2026-11-27"])
    expect(quickNights("2026-12-01")).toEqual(["2026-12-01", "2026-11-30"])
  })
})

describe("isReportableNight", () => {
  it("지난 밤은 날짜 제한 없이 남길 수 있다", () => {
    expect(isReportableNight("2026-11-28", "2026-11-28")).toBe(true)
    expect(isReportableNight("2026-11-20", "2026-11-28")).toBe(true)
    expect(isReportableNight("2023-08-12", "2026-11-28")).toBe(true)
  })
  it("미래의 밤과 없는 날짜는 막는다", () => {
    expect(isReportableNight("2026-11-29", "2026-11-28")).toBe(false)
    expect(isReportableNight("2026-02-30", "2026-11-28")).toBe(false)
    expect(isReportableNight("", "2026-11-28")).toBe(false)
    expect(isReportableNight("2026-1-5", "2026-11-28")).toBe(false)
  })
})

describe("nightOfShot", () => {
  it("정오 전에 찍은 사진은 전날 저녁에 시작한 밤이다", () => {
    expect(nightOfShot("2026-11-28T02:10", "2026-11-28")).toBe("2026-11-27")
    expect(nightOfShot("2026-11-28T11:59", "2026-11-28")).toBe("2026-11-27")
    expect(nightOfShot("2026-12-01T00:30", "2026-12-01")).toBe("2026-11-30")
  })
  it("정오부터는 그날 밤이다", () => {
    expect(nightOfShot("2026-11-27T12:00", "2026-11-28")).toBe("2026-11-27")
    expect(nightOfShot("2026-11-27T21:40", "2026-11-28")).toBe("2026-11-27")
    expect(nightOfShot("2023-08-12T22:00", "2026-11-28")).toBe("2023-08-12")
  })
  it("오늘 밤보다 늦은 밤이나 읽을 수 없는 시각이면 null이다", () => {
    expect(nightOfShot("2026-11-29T21:00", "2026-11-28")).toBeNull()
    expect(nightOfShot("어제", "2026-11-28")).toBeNull()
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

describe("올린 날", () => {
  it("올린 시각은 한국 날짜로 본다", () => {
    expect(seoulDateOf("2026-11-29T15:30:00Z")).toBe("2026-11-30")
    expect(seoulDateOf("2026-11-29T14:59:59Z")).toBe("2026-11-29")
    expect(seoulDateOf("깨진 값")).toBeNull()
  })
  it("다녀온 밤 그날이나 다음 날 올렸으면 적지 않는다", () => {
    expect(reportPostedText("2026-11-27", "2026-11-27T13:00:00Z", "2026-11-30")).toBeNull()
    // 다음 날 한국 시간 밤 11시 59분
    expect(reportPostedText("2026-11-27", "2026-11-28T14:59:00Z", "2026-11-30")).toBeNull()
    expect(reportPostedText("2026-11-27", undefined, "2026-11-30")).toBeNull()
    // 다음 날 새벽 3시는 아직 다음 날 밤이다
    expect(reportPostedText("2026-11-27", "2026-11-28T18:00:00Z", "2026-11-30")).toBeNull()
  })
  it("이틀 넘게 지나 올렸으면 올린 날을 적는다", () => {
    // 한국 시간 11월 29일 새벽 4시. 그 밤(29일 밤)에 올린 것이다
    expect(reportPostedText("2026-11-27", "2026-11-28T19:00:00Z", "2026-11-30")).toBe("어제 올림")
    expect(reportPostedText("2026-11-20", "2026-11-30T01:00:00Z", "2026-11-30")).toBe("오늘 올림")
    expect(reportPostedText("2023-08-12", "2026-11-25T03:00:00Z", "2026-11-30")).toBe("11월 25일에 올림")
    expect(reportPostedText("2023-08-12", "2025-03-02T03:00:00Z", "2026-11-30")).toBe("2025년 3월 2일에 올림")
  })
  it("새벽에 올리면 오늘 밤이 어제 날짜라도 오늘 올린 것이다", () => {
    expect(reportPostedText("2026-11-20", "2026-11-30T17:00:00Z", "2026-11-30")).toBe("오늘 올림")
  })
  it("올린 날을 적으면 다녀온 밤에 밤을 붙인다", () => {
    expect(reportWhenText({ nightDate: "2023-08-12", createdAt: "2026-11-25T03:00:00Z" }, "2026-11-30")).toBe("2023년 8월 밤 · 11월 25일에 올림")
    expect(reportWhenText({ nightDate: "2026-11-25", createdAt: "2026-11-29T03:00:00Z" }, "2026-11-30")).toBe("11/25 (수) 밤 · 어제 올림")
    expect(reportWhenText({ nightDate: "2026-11-29", createdAt: "2026-11-30T03:00:00Z" }, "2026-11-30")).toBe("어젯밤")
    expect(reportWhenText({ nightDate: "2023-08-12" }, "2026-11-30")).toBe("2023년 8월")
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
  it("명소가 아닌 자리의 카드는 근처 후기 한 쪽을 그대로 넘겨 같은 규칙으로 고른다", () => {
    const nearby = [
      { ...REPORTS.mine[0], reportId: 21, media: [] },
      { ...REPORTS.mine[1], reportId: 20, media: [photo(6, true), photo(7)] },
    ]
    expect(reviewSummary({ recent: nearby })).toEqual({ thumbUrls: ["t7"], latest: nearby[0] })
  })
})

describe("reviewList", () => {
  it("다녀온 밤이 늦은 것부터이고 내 후기는 내 것으로 바꿔 표시한다", () => {
    const other = { reportId: 7, nightDate: "2026-11-26", nickname: "나그네", outcome: "PARTLY" as const, conditions: [], text: null, media: [] }
    const publicMine = { ...REPORTS.mine[0], text: null }
    const rows = reviewList({ ...REPORTS, recent: [publicMine, other], mine: [{ ...REPORTS.mine[0], text: "내 글" }, REPORTS.mine[1]] })
    expect(rows.map((row) => [row.report.reportId, row.mine, row.beyond])).toEqual([
      [3, true, false],
      [7, false, false],
      [2, true, true],
    ])
    expect(rows[0].report.text).toBe("내 글")
  })
  it("최근 후기에 들지 못한 내 후기는 최근 후기 뒤에 늦은 밤부터 붙인다", () => {
    const recent = [
      { reportId: 9, nightDate: "2026-11-20", nickname: "나그네", outcome: "PARTLY" as const, conditions: [], text: null, media: [] },
    ]
    const old = { ...REPORTS.mine[1], reportId: 4, nightDate: "2025-08-03" }
    const newer = { ...REPORTS.mine[1], reportId: 5, nightDate: "2026-01-02" }
    const rows = reviewList({ ...REPORTS, recent, mine: [old, newer] })
    expect(rows.map((row) => row.report.reportId)).toEqual([9, 5, 4])
  })
})

describe("명소 바로 옆의 내 좌표 후기", () => {
  const base = { nightDate: "2026-11-26", nickname: "나", outcome: "CLEAR" as const, conditions: [], text: null, media: [] }
  const adjacent = { ...base, reportId: 31, spotId: null, memberId: 7 }
  const othersAdjacent = { ...base, reportId: 32, spotId: null, memberId: 9 }
  const spotReview = { ...base, reportId: 33, spotId: 1, memberId: 7 }

  it("명소 번호가 없고 남긴 사람이 나일 때만 센다", () => {
    expect(isOwnAdjacent(adjacent, 7)).toBe(true)
    expect(isOwnAdjacent(othersAdjacent, 7)).toBe(false)
    expect(isOwnAdjacent(spotReview, 7)).toBe(false)
    expect(isOwnAdjacent({ spotId: undefined, memberId: 7 }, 7)).toBe(false)
  })
  it("로그인하지 않았거나 회원 번호를 모르면 내 후기가 아니다", () => {
    expect(isOwnAdjacent(adjacent, null)).toBe(false)
    expect(isOwnAdjacent(adjacent, undefined)).toBe(false)
  })
  it("목록에서는 내 후기(adjacent)로 올리고, 남의 것과 명소 후기는 그대로 둔다", () => {
    const rows = reviewList({ ...REPORTS, recent: [adjacent, othersAdjacent, spotReview], mine: [spotReview] }, 7)
    expect(rows.map((row) => [row.report.reportId, row.mine, row.adjacent])).toEqual([
      [31, true, true],
      [32, false, false],
      [33, true, false],
    ])
    // 내 후기에 든 것은 명소 후기로 고치므로 adjacent가 아니다. 회원 번호를 모르면 아무것도 올리지 않는다
    expect(reviewList({ ...REPORTS, recent: [adjacent], mine: [] }).map((row) => row.mine)).toEqual([false])
  })
})

describe("hiddenReviewCount", () => {
  it("전체 후기 수에서 목록에 든 것(최근 후기와 그 밖의 내 후기)을 뺀다", () => {
    const recent = Array.from({ length: 20 }, (_, index) => ({
      reportId: 100 + index,
      nightDate: "2026-11-20",
      nickname: "나그네",
      outcome: "PARTLY" as const,
      conditions: [],
      text: null,
      media: [],
    }))
    expect(hiddenReviewCount({ ...REPORTS, total: 35, recent, mine: [REPORTS.mine[0]] })).toBe(14)
    expect(hiddenReviewCount({ ...REPORTS, total: 21, recent, mine: [{ ...REPORTS.mine[0], reportId: 100 }] })).toBe(1)
    expect(hiddenReviewCount({ ...REPORTS, total: 2 })).toBe(0)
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
