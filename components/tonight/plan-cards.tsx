"use client"

import Link from "next/link"
import { moonFact } from "@/lib/tonight/facts"
import { feedbackQuestion } from "@/lib/tonight/plan-feedback"
import { planNightPlace, type Plan } from "@/lib/tonight/plans"
import { nightName, windowText } from "@/lib/tonight/time"
import { patternText } from "@/lib/tonight/wording"
import { CalendarIcon, ChevronIcon } from "./icons"
import { PlanFeedbackForm } from "./plan-feedback-form"
import { Rating } from "./rating"

/** 계획 카드에 적는 그 밤의 한 줄과 달 한 줄 */
export function planLines(plan: Plan): { sky: string; moon: string | null } {
  if (plan.closed) return { sky: "이날 밤에는 길이 막혀요", moon: null }
  const place = planNightPlace(plan)
  if (!place) return { sky: "아직 예보가 없어요", moon: null }
  const moon = moonFact(place)
  return {
    sky: place.bestWindow ? `${windowText(place.bestWindow)}에 맑아요` : patternText(place.pattern),
    moon: moon ? `${moon.title}. ${moon.detail.split(" · ")[0]}` : null,
  }
}

/** 첫 화면 맨 위의 계획 카드. 다가오는 계획을 가까운 밤부터 놓고, 누르면 계획 화면을 연다 */
export function PlanCards({ plans, tonight }: { plans: readonly Plan[]; tonight: string }) {
  const coming = plans.filter((plan) => plan.status === "PLANNED")
  if (coming.length === 0) return null
  return (
    <section className="plan-cards" aria-label="내 계획">
      {coming.slice(0, 3).map((plan) => {
        const lines = planLines(plan)
        return (
          <Link key={plan.id} href={`/plans/${plan.id}`} className="plan-card">
            <span className="plan-card-icon" aria-hidden="true">
              <CalendarIcon />
            </span>
            <span className="plan-card-text">
              <small>{nightName(plan.date, tonight)} 계획</small>
              <b>{plan.place.name}</b>
              <small>{lines.sky}</small>
              {lines.moon ? <small>{lines.moon}</small> : null}
            </span>
            {plan.night && !plan.closed ? <Rating level={plan.night.level} compact /> : null}
            <ChevronIcon />
          </Link>
        )
      })}
    </section>
  )
}

/** 다녀온 밤을 묻는 카드. 한 번에 하나만 묻는다 */
export function FeedbackCard({ plan, tonight, onDone }: { plan: Plan; tonight: string; onDone: (result: "sent" | "skipped") => void }) {
  return (
    <section className="fb-card" aria-label="다녀온 밤">
      <PlanFeedbackForm key={plan.id} planId={plan.id} question={feedbackQuestion(plan, tonight)} onDone={onDone} />
    </section>
  )
}
