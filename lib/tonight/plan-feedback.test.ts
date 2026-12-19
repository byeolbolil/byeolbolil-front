import { describe, expect, it } from "vitest"
import {
  FIRST_STEP,
  differentBody,
  feedbackQuestion,
  feedbackReasonLabels,
  feedbackReducer,
  feedbackSummary,
  generalFeedbackBody,
  generalFeedbackProblem,
  matchedBody,
  missedBody,
  type FeedbackAction,
  type FeedbackStep,
} from "./plan-feedback"

const place = { type: "SPOT" as const, spotId: 2, name: "평창 육백마지기", latitude: 37.4087, longitude: 128.5104 }

function run(...actions: FeedbackAction[]): FeedbackStep {
  return actions.reduce(feedbackReducer, FIRST_STEP)
}

describe("feedbackQuestion", () => {
  it("어젯밤 계획이면 어젯밤이라고 부른다", () => {
    expect(feedbackQuestion({ date: "2026-11-27", place }, "2026-11-28")).toBe("어젯밤 평창 육백마지기 다녀오셨나요?")
  })
  it("그보다 전이면 날짜로 부른다", () => {
    expect(feedbackQuestion({ date: "2026-11-25", place }, "2026-11-28")).toBe("11월 25일 밤 평창 육백마지기 다녀오셨나요?")
  })
})

describe("feedbackReducer", () => {
  it("다녀왔으면 비슷했는지, 못 갔으면 까닭을 묻는다", () => {
    expect(run({ type: "went", went: true })).toEqual({ step: "matched" })
    expect(run({ type: "went", went: false })).toEqual({ step: "missed" })
  })
  it("달랐어요는 비슷했는지 묻는 단계에서만 까닭 고르기로 간다", () => {
    expect(run({ type: "different" })).toEqual(FIRST_STEP)
    expect(run({ type: "went", went: true }, { type: "different" })).toEqual({ step: "reasons", reasons: [], comment: "" })
  })
  it("까닭을 눌러 켜고 다시 눌러 끈다", () => {
    const state = run(
      { type: "went", went: true },
      { type: "different" },
      { type: "toggleReason", reason: "CLOUD" },
      { type: "toggleReason", reason: "ACCESS" },
      { type: "toggleReason", reason: "CLOUD" },
    )
    expect(state).toEqual({ step: "reasons", reasons: ["ACCESS"], comment: "" })
  })
  it("한 줄 의견은 300자에서 자른다", () => {
    const state = run({ type: "went", went: true }, { type: "different" }, { type: "comment", comment: "가".repeat(301) })
    expect(state.step === "reasons" && state.comment.length).toBe(300)
  })
  it("까닭 고르기에서 뒤로 가면 비슷했는지 다시 묻는다", () => {
    expect(run({ type: "went", went: true }, { type: "different" }, { type: "back" })).toEqual({ step: "matched" })
    expect(run({ type: "went", went: false }, { type: "back" })).toEqual(FIRST_STEP)
  })
})

describe("보낼 본문", () => {
  it("비슷했으면 matched true", () => {
    expect(matchedBody()).toEqual({ went: true, matched: true })
  })
  it("달랐으면 고른 까닭을 화면 순서로, 의견은 다듬어서 보낸다", () => {
    const state = run(
      { type: "went", went: true },
      { type: "different" },
      { type: "toggleReason", reason: "OTHER" },
      { type: "toggleReason", reason: "CLOUD" },
      { type: "comment", comment: "  구름이 더 많았어요 " },
    )
    expect(differentBody(state)).toEqual({ went: true, matched: false, reasons: ["CLOUD", "OTHER"], comment: "구름이 더 많았어요" })
  })
  it("고른 까닭이 없으면 보낼 수 없고, 빈 의견은 빼고 보낸다", () => {
    const empty = run({ type: "went", went: true }, { type: "different" })
    expect(differentBody(empty)).toBeNull()
    expect(differentBody(feedbackReducer(empty, { type: "toggleReason", reason: "NEARBY_LIGHT" }))).toEqual({
      went: true,
      matched: false,
      reasons: ["NEARBY_LIGHT"],
    })
  })
  it("못 갔으면 까닭 하나", () => {
    expect(missedBody("SCHEDULE")).toEqual({ went: false, missedReason: "SCHEDULE" })
  })
})

describe("남긴 피드백 요약", () => {
  it("다녀왔는지와 비슷했는지를 한 줄로 적는다", () => {
    expect(feedbackSummary({ went: true, matched: true })).toBe("다녀왔고 앱이 알려 준 것과 비슷했어요")
    expect(feedbackSummary({ went: true, matched: false, reasons: ["CLOUD"] })).toBe("다녀왔고 앱이 알려 준 것과 달랐어요")
    expect(feedbackSummary({ went: false, missedReason: "FORECAST" })).toBe("못 갔어요. 예보가 나빠져서")
  })
  it("달랐던 것의 이름은 화면 순서로", () => {
    expect(feedbackReasonLabels({ went: true, matched: false, reasons: ["ACCESS", "CLOUD"] })).toEqual(["구름", "가는 길·주차"])
  })
})

describe("의견 보내기", () => {
  it("갈래를 고르지 않았거나 글이 비었거나 길면 막는다", () => {
    expect(generalFeedbackProblem(null, "좋아요")).toBe("category")
    expect(generalFeedbackProblem("APP", "   ")).toBe("empty")
    expect(generalFeedbackProblem("APP", "가".repeat(1001))).toBe("long")
    expect(generalFeedbackProblem("APP", "가".repeat(1000))).toBeNull()
  })
  it("보는 주소는 쿼리를 떼고 함께 보낸다", () => {
    expect(generalFeedbackBody("SPOT", " 주차장이 닫혔어요 ", "/s/2?ref=mcp")).toEqual({ category: "SPOT", comment: "주차장이 닫혔어요", path: "/s/2" })
    expect(generalFeedbackBody("IDEA", "좋아요", null)).toEqual({ category: "IDEA", comment: "좋아요" })
  })
})
