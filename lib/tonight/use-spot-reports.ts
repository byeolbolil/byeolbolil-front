"use client"

import { useEffect, useState } from "react"
import { reportsApi } from "@/lib/api/reports"
import { authStore } from "@/lib/store/authStore"
import type { SpotReports } from "./reports"

export type SpotReportsState =
  | { status: "loading" }
  | { status: "ready"; reports: SpotReports }
  /** 받지 못했거나 후기를 받지 않는 곳(체험 시설)이다 */
  | { status: "failed" }

/**
 * 명소 하나의 후기. `revision`이 바뀌면(남기거나 고치거나 지우면) 다시 받는다.
 * 로그인하거나 로그아웃해도 다시 받는다. 내 후기(`mine`)는 로그인해야 오고, 후기 화면의 고치기와 지우기가 그것을 본다.
 * 다른 명소로 넘어가면 앞 명소의 후기를 내놓지 않는다. `spotId`가 null이면(명소가 아닌 자리) 받지 않는다.
 */
export function useSpotReports(spotId: number | null, revision: number): SpotReportsState {
  const loggedIn = authStore((auth) => auth.isAuthenticated)
  const [state, setState] = useState<{ spotId: number; value: SpotReportsState } | null>(null)

  useEffect(() => {
    if (spotId === null) return
    const controller = new AbortController()
    reportsApi
      .list(spotId, controller.signal)
      .then((reports) => setState({ spotId, value: { status: "ready", reports } }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ spotId, value: { status: "failed" } })
      })
    return () => controller.abort()
  }, [spotId, revision, loggedIn])

  return spotId !== null && state?.spotId === spotId ? state.value : { status: "loading" }
}
