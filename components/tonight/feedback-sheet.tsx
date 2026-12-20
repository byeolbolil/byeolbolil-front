"use client"

import { useState } from "react"
import { PlanRequestError, plansApi } from "@/lib/api/plans"
import {
  ANONYMITY_LINE,
  FEEDBACK_CATEGORIES,
  GENERAL_COMMENT_MAX,
  GENERAL_PROBLEM_TEXT,
  generalFeedbackProblem,
  type FeedbackCategory,
  type GeneralProblem,
} from "@/lib/tonight/plan-feedback"
import { Sheet } from "./sheet"

interface FeedbackSheetProps {
  onSent: () => void
  onClose: () => void
}

/**
 * 메뉴의 "의견 보내기". 로그인하지 않아도 보낼 수 있다. 무엇에 관한 것인지 하나 고르고 글을 적으면, 보고 있던 주소와 함께
 * 운영자에게 간다.
 */
export function FeedbackSheet({ onSent, onClose }: FeedbackSheetProps) {
  const [category, setCategory] = useState<FeedbackCategory | null>(null)
  const [comment, setComment] = useState("")
  const [problem, setProblem] = useState<GeneralProblem | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (busy) return
    const found = generalFeedbackProblem(category, comment)
    setProblem(found)
    if (found || category === null) return
    setBusy(true)
    setFailure(null)
    try {
      await plansApi.sendFeedback(category, comment, window.location.pathname)
      onSent()
    } catch (error) {
      const status = error instanceof PlanRequestError ? error.status : 0
      setFailure(
        status === 429
          ? "의견을 많이 보내서 잠시 막혔어요. 잠시 뒤에 다시 시도해 주세요."
          : "의견을 보내지 못했어요. 잠시 뒤에 다시 시도해 주세요.",
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title="의견 보내기" onClose={onClose}>
      <div className="q">
        <div className="ql" id="feedback-category">
          무엇에 관한 의견인가요?
        </div>
        <div className="seg" role="group" aria-labelledby="feedback-category">
          {FEEDBACK_CATEGORIES.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={category === item.value}
              onClick={() => {
                setCategory(item.value)
                if (problem === "category") setProblem(null)
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        {problem === "category" ? <p className="field-error">{GENERAL_PROBLEM_TEXT.category}</p> : null}
      </div>
      <div className="q">
        <label className="ql" htmlFor="feedback-comment">
          의견
        </label>
        <textarea
          id="feedback-comment"
          className="text-input report-text-input"
          rows={5}
          maxLength={GENERAL_COMMENT_MAX}
          value={comment}
          disabled={busy}
          onChange={(event) => {
            setComment(event.target.value)
            if (problem === "empty" || problem === "long") setProblem(null)
          }}
        />
        {problem === "empty" || problem === "long" ? (
          <p className="field-error">{GENERAL_PROBLEM_TEXT[problem]}</p>
        ) : (
          <p className="field-note">
            {comment.length}/{GENERAL_COMMENT_MAX}
          </p>
        )}
      </div>
      {failure ? (
        <p className="field-error" role="alert">
          {failure}
        </p>
      ) : null}
      <div className="actions">
        <button type="button" className="btn primary" disabled={busy} aria-busy={busy} onClick={() => void submit()}>
          {busy ? "보내는 중" : "보내기"}
        </button>
      </div>
      <p className="sheet-note">{ANONYMITY_LINE}</p>
    </Sheet>
  )
}
