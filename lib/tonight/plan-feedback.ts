/**
 * 다녀온 밤의 피드백(계획에 붙는 것)과 메뉴의 "의견 보내기". 둘 다 운영자만 읽고, 나중에 이름 없이 공개될 수 있다고 알린다
 * (백엔드 docs/decisions.md "계획과 피드백"). 화면의 단계와 보낼 본문을 여기서 정하고, 요청은 `lib/api/plans.ts`가 한다.
 */
import type { FeedbackReason, MissedReason, Plan, PlanFeedback } from "./plans"
import { daysBetween } from "./time"
import { monthDayText } from "./week"

/** 첫 물음. 어젯밤의 계획이면 "어젯밤", 그보다 전이면 날짜로 부른다 */
export function feedbackQuestion(plan: Pick<Plan, "date" | "place">, tonight: string): string {
  const night = daysBetween(plan.date, tonight) === 1 ? "어젯밤" : `${monthDayText(plan.date)} 밤`
  return `${night} ${plan.place.name} 다녀오셨나요?`
}

export const FEEDBACK_REASONS: ReadonlyArray<{ value: FeedbackReason; label: string }> = [
  { value: "CLOUD", label: "구름" },
  { value: "SKY_BRIGHTNESS", label: "하늘 밝기" },
  { value: "NEARBY_LIGHT", label: "주변 불빛" },
  { value: "ACCESS", label: "가는 길·주차" },
  { value: "OTHER", label: "그 밖" },
]

export const MISSED_REASONS: ReadonlyArray<{ value: MissedReason; label: string }> = [
  { value: "FORECAST", label: "예보가 나빠져서" },
  { value: "SCHEDULE", label: "일정이 생겨서" },
  { value: "OTHER", label: "그 밖" },
]

/** 한 줄 의견의 길이 한도. 서버와 같다 */
export const FEEDBACK_COMMENT_MAX = 300

/** 피드백 아래에 두는 한 줄 */
export const ANONYMITY_LINE = "남긴 의견은 나중에 이름 없이 공개될 수 있어요"

/**
 * 피드백의 단계. 다녀왔는지 묻고, 다녀왔으면 앱이 알려 준 것과 비슷했는지, 달랐으면 무엇이 달랐는지 묻는다.
 * 못 갔으면 까닭 하나를 고르면 끝이다.
 */
export type FeedbackStep =
  | { step: "went" }
  | { step: "matched" }
  | { step: "reasons"; reasons: FeedbackReason[]; comment: string }
  | { step: "missed" }

export type FeedbackAction =
  | { type: "went"; went: boolean }
  /** "달랐어요". 무엇이 달랐는지 고르는 단계로 간다 */
  | { type: "different" }
  | { type: "toggleReason"; reason: FeedbackReason }
  | { type: "comment"; comment: string }
  | { type: "back" }

export const FIRST_STEP: FeedbackStep = { step: "went" }

export function feedbackReducer(state: FeedbackStep, action: FeedbackAction): FeedbackStep {
  switch (action.type) {
    case "went":
      return state.step === "went" ? (action.went ? { step: "matched" } : { step: "missed" }) : state
    case "different":
      return state.step === "matched" ? { step: "reasons", reasons: [], comment: "" } : state
    case "toggleReason":
      if (state.step !== "reasons") return state
      return {
        ...state,
        reasons: state.reasons.includes(action.reason)
          ? state.reasons.filter((reason) => reason !== action.reason)
          : [...state.reasons, action.reason],
      }
    case "comment":
      return state.step === "reasons" ? { ...state, comment: action.comment.slice(0, FEEDBACK_COMMENT_MAX) } : state
    case "back":
      if (state.step === "reasons") return { step: "matched" }
      return FIRST_STEP
  }
}

/** 다녀왔고 비슷했다 */
export function matchedBody(): PlanFeedback {
  return { went: true, matched: true }
}

/** 다녀왔고 달랐다. 고른 것이 없으면 보낼 수 없다(null) */
export function differentBody(state: FeedbackStep): PlanFeedback | null {
  if (state.step !== "reasons" || state.reasons.length === 0) return null
  // 서버가 받는 순서(화면의 순서)로 맞춰 보낸다
  const reasons = FEEDBACK_REASONS.map((item) => item.value).filter((value) => state.reasons.includes(value))
  const comment = state.comment.trim()
  return { went: true, matched: false, reasons, ...(comment ? { comment } : {}) }
}

/** 못 갔다 */
export function missedBody(reason: MissedReason): PlanFeedback {
  return { went: false, missedReason: reason }
}

/** 남긴 피드백을 한 줄로. 계획 화면에서 이미 남겼을 때 보여 준다 */
export function feedbackSummary(feedback: PlanFeedback): string {
  if (!feedback.went) {
    const reason = MISSED_REASONS.find((item) => item.value === feedback.missedReason)?.label
    return reason ? `못 갔어요. ${reason}` : "못 갔어요"
  }
  return feedback.matched !== false ? "다녀왔고 앱이 알려 준 것과 비슷했어요" : "다녀왔고 앱이 알려 준 것과 달랐어요"
}

/** 달랐다고 고른 것들의 이름. 조사를 붙이지 않게 따로 적는다 */
export function feedbackReasonLabels(feedback: PlanFeedback): string[] {
  return FEEDBACK_REASONS.filter((item) => feedback.reasons?.includes(item.value)).map((item) => item.label)
}

export type FeedbackCategory = "FORECAST" | "SPOT" | "APP" | "IDEA" | "OTHER"

export const FEEDBACK_CATEGORIES: ReadonlyArray<{ value: FeedbackCategory; label: string }> = [
  { value: "FORECAST", label: "예보" },
  { value: "SPOT", label: "명소" },
  { value: "APP", label: "앱 사용" },
  { value: "IDEA", label: "제안" },
  { value: "OTHER", label: "그 밖" },
]

/** "의견 보내기"의 글 길이 한도. 서버와 같다 */
export const GENERAL_COMMENT_MAX = 1000

export type GeneralProblem = "category" | "empty" | "long"

/** 보내기 전에 막을 것. 없으면 null */
export function generalFeedbackProblem(category: FeedbackCategory | null, comment: string): GeneralProblem | null {
  if (category === null) return "category"
  const trimmed = comment.trim()
  if (trimmed.length === 0) return "empty"
  if (trimmed.length > GENERAL_COMMENT_MAX) return "long"
  return null
}

export const GENERAL_PROBLEM_TEXT: Record<GeneralProblem, string> = {
  category: "무엇에 관한 의견인지 골라 주세요.",
  empty: "의견을 적어 주세요.",
  long: `${GENERAL_COMMENT_MAX}자까지 적을 수 있어요.`,
}

/** 보내는 본문. 지금 보고 있는 주소를 함께 보낸다(쿼리는 뗀다) */
export function generalFeedbackBody(category: FeedbackCategory, comment: string, path: string | null): Record<string, string> {
  return { category, comment: comment.trim(), ...(path ? { path: path.split("?")[0].slice(0, 200) } : {}) }
}
