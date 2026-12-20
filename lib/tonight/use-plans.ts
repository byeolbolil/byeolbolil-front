"use client"

import { useEffect, useState } from "react"
import { plansApi } from "@/lib/api/plans"
import type { PlanList } from "./plans"

export type PlansState = { status: "idle" | "loading" | "failed" } | { status: "ready"; list: PlanList }

/**
 * 내 계획과 다녀왔는지 물을 지난 계획. 로그인했을 때만 받고, `revision`이 바뀌면 다시 받는다.
 * 받지 못해도 첫 화면은 그대로 두고 계획 카드만 그리지 않는다.
 */
export function usePlans(enabled: boolean, revision: number): PlansState {
  const [state, setState] = useState<PlansState>({ status: "idle" })
  useEffect(() => {
    if (!enabled) {
      setState({ status: "idle" })
      return
    }
    let cancelled = false
    setState((current) => (current.status === "ready" ? current : { status: "loading" }))
    plansApi
      .list()
      .then((list) => {
        if (!cancelled) setState({ status: "ready", list })
      })
      .catch(() => {
        if (!cancelled) setState({ status: "failed" })
      })
    return () => {
      cancelled = true
    }
  }, [enabled, revision])
  return state
}
