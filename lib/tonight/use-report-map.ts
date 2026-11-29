"use client"

import { useEffect, useState } from "react"
import { reportsApi } from "@/lib/api/reports"
import type { ReportMap } from "./report-map"

export type ReportMapState = { status: "idle" | "loading" | "failed" } | { status: "ready"; map: ReportMap }

/** 지도의 후기 레이어. 레이어를 켰을 때만 받고, 후기를 남기거나 고치거나 지우면(`revision`) 다시 받는다 */
export function useReportMap(enabled: boolean, revision: number): ReportMapState {
  const [state, setState] = useState<{ revision: number; value: ReportMapState } | null>(null)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    reportsApi
      .map(controller.signal)
      .then((map) => setState({ revision, value: { status: "ready", map } }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ revision, value: { status: "failed" } })
      })
    return () => controller.abort()
  }, [enabled, revision])
  if (!enabled) return { status: "idle" }
  // 다시 받는 동안에는 앞의 표식을 그대로 둔다
  if (state?.value.status === "ready") return state.value
  return state?.revision === revision ? state.value : { status: "loading" }
}
