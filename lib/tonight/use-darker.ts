"use client"

import { useEffect, useState } from "react"
import { fetchDarker, type DarkerPlace } from "./darker"
import type { Coordinates } from "./settings"

/** 이미 물어본 좌표의 답. 하늘 밝기와 도로는 바뀌지 않는 값이라 다시 묻지 않는다 */
const known = new Map<string, DarkerPlace[]>()

const keyOf = (position: Coordinates, radiusKm: number) => `${position.lat.toFixed(4)},${position.lon.toFixed(4)},${radiusKm}`

export type DarkerState = { status: "loading" } | { status: "ready"; places: DarkerPlace[] } | { status: "error" }

/**
 * 기준 좌표에서 `radiusKm` 안의 더 어두운 곳. 기준 좌표가 없으면 null이다. `retry`가 바뀌면 실패한 요청을 다시 보낸다.
 */
export function useDarker(origin: Coordinates | null, radiusKm: number, retry = 0): DarkerState | null {
  const key = origin ? keyOf(origin, radiusKm) : null
  const lat = origin?.lat ?? null
  const lon = origin?.lon ?? null
  const [resolved, setResolved] = useState<{ key: string; retry: number; state: DarkerState } | null>(null)

  useEffect(() => {
    if (key === null || lat === null || lon === null) return
    const cached = known.get(key)
    if (cached) {
      setResolved({ key, retry, state: { status: "ready", places: cached } })
      return
    }
    const controller = new AbortController()
    fetchDarker({ lat, lon }, radiusKm, controller.signal)
      .then((places) => {
        known.set(key, places)
        setResolved({ key, retry, state: { status: "ready", places } })
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return
        setResolved({ key, retry, state: { status: "error" } })
      })
    return () => controller.abort()
  }, [key, lat, lon, radiusKm, retry])

  if (key === null) return null
  return resolved && resolved.key === key && resolved.retry === retry ? resolved.state : { status: "loading" }
}
