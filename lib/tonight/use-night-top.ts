"use client"

import { useEffect, useState } from "react"
import { buildNightView } from "./facts"
import type { NightPlace, NightQuery } from "./types"
import { fetchNightWithAuth } from "./use-night"

/**
 * 한 밤의 가장 좋은 곳. "다음 좋은 밤" 줄에 그 밤 어디서 언제 맑은지 적고, 알림을 켤 때 북마크할 곳으로 쓴다.
 * `date`가 null이면 받지 않는다. 받지 못하거나 가볼 만한 곳이 없으면 null이다. 미리 받아 둔 밤이면 캐시가 답한다.
 */
export function useNightTop(date: string | null, query: NightQuery): NightPlace | null {
  const [state, setState] = useState<{ key: string; place: NightPlace | null } | null>(null)
  const queryKey = JSON.stringify(query)
  const key = date ? `${date}#${queryKey}` : null

  useEffect(() => {
    if (!date || !key) return
    const controller = new AbortController()
    fetchNightWithAuth(date, JSON.parse(queryKey) as NightQuery, controller.signal)
      .then((night) => setState({ key, place: buildNightView(night).top }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ key, place: null })
      })
    return () => controller.abort()
  }, [date, key, queryKey])

  return state && state.key === key ? state.place : null
}
