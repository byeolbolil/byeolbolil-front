"use client"

import { useReducer, useState, type ReactNode } from "react"
import { PlanRequestError, plansApi } from "@/lib/api/plans"
import {
  ANONYMITY_LINE,
  FEEDBACK_COMMENT_MAX,
  FEEDBACK_REASONS,
  FIRST_STEP,
  MISSED_REASONS,
  differentBody,
  feedbackReducer,
  matchedBody,
  missedBody,
} from "@/lib/tonight/plan-feedback"
import type { PlanFeedback } from "@/lib/tonight/plans"
import { CloseIcon } from "./icons"

interface PlanFeedbackFormProps {
  planId: number
  /** 첫 물음. "어젯밤 평창 육백마지기 다녀오셨나요?" */
  question: string
  /** 보냈거나(`sent`) 묻지 않기로 했을 때(`skipped`) */
  onDone: (result: "sent" | "skipped") => void
  /** 묻지 않기 버튼을 둘지. 알림으로 연 계획 화면에서는 두지 않는다 */
  dismissible?: boolean
}

/**
 * 다녀온 밤의 피드백. 다녀왔는지, 앱이 알려 준 것과 비슷했는지, 달랐으면 무엇이 달랐는지를 차례로 묻는다.
 * 첫 화면의 질문 카드와 계획 화면이 같이 쓴다. 남긴 의견은 운영자만 보고, 나중에 이름 없이 공개될 수 있다고 맨 아래에 적는다.
 */
export function PlanFeedbackForm({ planId, question, onDone, dismissible = true }: PlanFeedbackFormProps) {
  const [step, act] = useReducer(feedbackReducer, FIRST_STEP)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<PlanFeedback | null>(null)
  /** 그 밤 저녁 6시 전이라 서버가 받지 않았다(400). 다시 보내도 같으므로 다시 보내기를 두지 않는다 */
  const [tooEarly, setTooEarly] = useState(false)

  const send = async (body: PlanFeedback) => {
    setBusy(true)
    setFailed(null)
    try {
      await plansApi.feedback(planId, body)
      onDone("sent")
    } catch (error) {
      // 이미 남겼으면(다른 기기에서) 남긴 것으로 본다
      if (error instanceof PlanRequestError && error.status === 409) onDone("sent")
      else if (error instanceof PlanRequestError && error.status === 400) setTooEarly(true)
      else setFailed(body)
    } finally {
      setBusy(false)
    }
  }
  const skip = async () => {
    setBusy(true)
    try {
      await plansApi.skipFeedback(planId)
    } catch {
      // 다시 묻지 않게 하는 요청이 실패하면 다음에 한 번 더 물을 뿐이다
    } finally {
      setBusy(false)
      onDone("skipped")
    }
  }

  let body: ReactNode
  if (step.step === "went") {
    body = (
      <>
        <p className="fb-q">{question}</p>
        <div className="fb-choices">
          <button type="button" className="btn" disabled={busy} onClick={() => act({ type: "went", went: true })}>
            다녀왔어요
          </button>
          <button type="button" className="btn" disabled={busy} onClick={() => act({ type: "went", went: false })}>
            못 갔어요
          </button>
        </div>
      </>
    )
  } else if (step.step === "matched") {
    body = (
      <>
        <p className="fb-q">앱이 알려 준 것과 비슷했나요?</p>
        <div className="fb-choices">
          <button type="button" className="btn" disabled={busy} aria-busy={busy} onClick={() => void send(matchedBody())}>
            비슷했어요
          </button>
          <button type="button" className="btn" disabled={busy} onClick={() => act({ type: "different" })}>
            달랐어요
          </button>
        </div>
      </>
    )
  } else if (step.step === "missed") {
    body = (
      <>
        <p className="fb-q">왜 못 갔나요?</p>
        <div className="fb-choices">
          {MISSED_REASONS.map((reason) => (
            <button key={reason.value} type="button" className="btn" disabled={busy} onClick={() => void send(missedBody(reason.value))}>
              {reason.label}
            </button>
          ))}
        </div>
      </>
    )
  } else {
    const ready = differentBody(step)
    body = (
      <>
        <p className="fb-q" id={`fb-reasons-${planId}`}>
          무엇이 달랐나요?
        </p>
        <div className="seg" role="group" aria-labelledby={`fb-reasons-${planId}`}>
          {FEEDBACK_REASONS.map((reason) => (
            <button
              key={reason.value}
              type="button"
              aria-pressed={step.reasons.includes(reason.value)}
              onClick={() => act({ type: "toggleReason", reason: reason.value })}
            >
              {reason.label}
            </button>
          ))}
        </div>
        <label className="fb-comment">
          <span>한 줄 의견</span>
          <input
            type="text"
            className="text-input"
            maxLength={FEEDBACK_COMMENT_MAX}
            autoComplete="off"
            enterKeyHint="send"
            value={step.comment}
            onChange={(event) => act({ type: "comment", comment: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing && ready) void send(ready)
            }}
          />
        </label>
        <div className="fb-choices">
          <button type="button" className="btn primary" disabled={busy || !ready} aria-busy={busy} onClick={() => ready && void send(ready)}>
            {busy ? "보내는 중" : "보내기"}
          </button>
        </div>
      </>
    )
  }

  return (
    <div className="fb-form">
      {dismissible ? (
        <button type="button" className="x-btn fb-skip" aria-label="이 계획은 묻지 않기" disabled={busy} onClick={() => void skip()}>
          <CloseIcon />
        </button>
      ) : null}
      {body}
      {tooEarly ? (
        <p className="field-error" role="alert">
          이날 밤의 의견은 저녁 6시부터 남길 수 있어요.
        </p>
      ) : null}
      {failed ? (
        <p className="field-error" role="alert">
          의견을 보내지 못했어요. 잠시 뒤에 다시 시도해 주세요.{" "}
          <button type="button" className="linkish" disabled={busy} onClick={() => void send(failed)}>
            다시 보내기
          </button>
        </p>
      ) : null}
      <p className="fb-anon">{ANONYMITY_LINE}</p>
    </div>
  )
}
