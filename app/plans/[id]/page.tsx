import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PlanPage } from "@/components/tonight/plan-page"

/** 내 계획이라 로그인한 사람만 본다. 검색에 싣지 않는다 */
export const metadata: Metadata = { title: "계획 | 별볼일", robots: { index: false } }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const planId = /^\d{1,12}$/.test(id) ? Number(id) : NaN
  if (!Number.isSafeInteger(planId) || planId <= 0) notFound()
  return <PlanPage id={planId} />
}
