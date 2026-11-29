"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { reportsApi, type NearbyCenter } from "@/lib/api/reports"
import { authStore } from "@/lib/store/authStore"
import { appendPage, type PlacedReport } from "./reports"

export type PagedReportsState =
  | { status: "loading" }
  | { status: "failed" }
  | {
      status: "ready"
      reports: PlacedReport[]
      hasNext: boolean
      /** 다음 쪽을 받는 중인지 */
      more: "idle" | "loading" | "failed"
    }

type Page = { reports: PlacedReport[]; hasNext: boolean }

/**
 * 쪽으로 받는 후기 목록. `key`가 바뀌면(다른 자리, 다른 범위) 첫 쪽부터 다시 받고, `revision`이 바뀌거나 로그인 상태가
 * 바뀌어도 다시 받는다. 내 후기인지(`mine`)는 로그인해야 알 수 있다. `key`가 null이면 받지 않는다.
 */
function usePagedReports(key: string | null, fetchPage: (page: number, signal: AbortSignal) => Promise<Page>, revision: number) {
  const loggedIn = authStore((auth) => auth.isAuthenticated)
  const [state, setState] = useState<{ key: string; page: number; value: PagedReportsState } | null>(null)
  const fetchRef = useRef(fetchPage)
  fetchRef.current = fetchPage
  const moreRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (key === null) return
    const controller = new AbortController()
    moreRef.current?.abort()
    fetchRef
      .current(0, controller.signal)
      .then((page) => setState({ key, page: 0, value: { status: "ready", reports: page.reports, hasNext: page.hasNext, more: "idle" } }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ key, page: 0, value: { status: "failed" } })
      })
    return () => controller.abort()
  }, [key, revision, loggedIn])

  const loadMore = useCallback(() => {
    if (!state || state.key !== key || state.value.status !== "ready" || !state.value.hasNext || state.value.more === "loading") return
    const current = state
    const shown = current.value.status === "ready" ? current.value.reports : []
    const controller = new AbortController()
    moreRef.current = controller
    setState({ ...current, value: { ...(current.value as Extract<PagedReportsState, { status: "ready" }>), more: "loading" } })
    fetchRef
      .current(current.page + 1, controller.signal)
      .then((page) =>
        setState((latest) =>
          latest?.key === current.key
            ? { key: current.key, page: current.page + 1, value: { status: "ready", reports: appendPage(shown, page.reports), hasNext: page.hasNext, more: "idle" } }
            : latest,
        ),
      )
      .catch(() => {
        if (controller.signal.aborted) return
        setState((latest) =>
          latest?.key === current.key && latest.value.status === "ready" ? { ...latest, value: { ...latest.value, more: "failed" } } : latest,
        )
      })
  }, [state, key])

  const value: PagedReportsState = key !== null && state?.key === key ? state.value : { status: "loading" }
  return { state: value, loadMore }
}

function centerKey(center: NearbyCenter | null): string | null {
  if (!center) return null
  const radius = center.radiusKm ?? ""
  return "spotId" in center ? `spot:${center.spotId}:${radius}` : `at:${center.lat.toFixed(5)},${center.lon.toFixed(5)}:${radius}`
}

/** 그 자리 근처의 다른 후기(`nearby`). 명소로 물으면 그 명소의 후기는 빠진다. 명소의 후기는 `useSpotReports`가 받는다 */
export function useNearbyReports(center: NearbyCenter | null, revision: number) {
  const key = centerKey(center)
  const centerRef = useRef(center)
  centerRef.current = center
  return usePagedReports(
    key,
    async (page, signal) => {
      const data = await reportsApi.nearby(centerRef.current as NearbyCenter, page, signal)
      return { reports: data.nearby, hasNext: data.hasNext }
    },
    revision,
  )
}

/** 전국의 최근 후기. `enabled`일 때만 받는다 */
export function useRecentReports(enabled: boolean, revision: number) {
  return usePagedReports(
    enabled ? "recent" : null,
    async (page, signal) => {
      const data = await reportsApi.recent(page, signal)
      return { reports: data.reports, hasNext: data.hasNext }
    },
    revision,
  )
}

/**
 * 고른 자리 근처의 후기 수. 지도 카드에 붙인다. 한 쪽(20개)을 넘으면 `more`가 true다. 받지 못했거나 받는 중이면 null이다.
 */
export function useNearbyCount(position: { lat: number; lon: number } | null, revision: number): { count: number; more: boolean } | null {
  const lat = position?.lat ?? null
  const lon = position?.lon ?? null
  const [state, setState] = useState<{ key: string; value: { count: number; more: boolean } } | null>(null)
  const key = lat === null || lon === null ? null : `${lat.toFixed(5)},${lon.toFixed(5)}`
  useEffect(() => {
    if (lat === null || lon === null || key === null) return
    const controller = new AbortController()
    reportsApi
      .nearby({ lat, lon }, 0, controller.signal)
      .then((data) => setState({ key, value: { count: data.nearby.length, more: data.hasNext } }))
      .catch(() => {})
    return () => controller.abort()
  }, [lat, lon, key, revision])
  return key !== null && state?.key === key ? state.value : null
}
