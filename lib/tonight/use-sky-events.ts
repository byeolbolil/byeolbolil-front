"use client"

import { useEffect, useState } from "react"
import { fetchMoon, moonUrl } from "./api"
import { fetchEvents, eventsUrl, type UpcomingEvent } from "./sky-events"

/**
 * 해와 달과 별의 위치로만 정해지는 값이라 날씨처럼 자주 바뀌지 않는다. 화면을 오가는 동안 같은 주소를 다시 받지 않도록
 * 한 시간 들고 있는다.
 */
const KEEP_MS = 60 * 60 * 1000
const keptNext = new Map<string, { at: number; date: string | null }>()
const keptEvents = new Map<string, { at: number; events: UpcomingEvent[] }>()

/**
 * 그 자리에서 은하수 중심이 다시 보이기 시작하는 밤. 달빛 달력 응답의 `milkyWayNextDate`다.
 * `position`이 없으면 받지 않는다. 장소 카드가 은하수가 뜨지 않는 밤에만 묻는다.
 */
export function useMilkyWayNext(position: { lat: number; lon: number } | null): string | null {
  const url = position ? moonUrl(position) : null
  const [state, setState] = useState<{ url: string | null; date: string | null }>({ url: null, date: null })

  useEffect(() => {
    if (!url || !position) return
    const cached = keptNext.get(url)
    if (cached && Date.now() - cached.at < KEEP_MS) {
      setState({ url, date: cached.date })
      return
    }
    const controller = new AbortController()
    fetchMoon(position, controller.signal)
      .then((calendar) => {
        const date = calendar.milkyWayNextDate ?? null
        keptNext.set(url, { at: Date.now(), date })
        setState({ url, date })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        // 받지 못하면 "언제부터"를 적지 않을 뿐이다
        console.warn("[milky-way] 다시 보이는 날을 받지 못했습니다:", error)
      })
    return () => controller.abort()
    // position은 url에 담겨 있다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url])

  return state.url === url ? state.date : null
}

/**
 * 오늘 밤부터 다가오는 유성우와 월식. 위치가 있으면 그 자리에서 보이는 구간이 들어 있다.
 * `enabled`가 거짓인 동안은 받지 않는다. 받지 못하면 빈 목록이다. 알림이 없을 뿐 다른 화면은 그대로다.
 */
export function useUpcomingEvents(position: { lat: number; lon: number } | null, enabled: boolean): UpcomingEvent[] {
  const url = enabled ? eventsUrl(position) : null
  const [state, setState] = useState<{ url: string | null; events: UpcomingEvent[] }>({ url: null, events: [] })

  useEffect(() => {
    if (!url) return
    const cached = keptEvents.get(url)
    if (cached && Date.now() - cached.at < KEEP_MS) {
      setState({ url, events: cached.events })
      return
    }
    const controller = new AbortController()
    fetchEvents(position, controller.signal)
      .then((events) => {
        keptEvents.set(url, { at: Date.now(), events })
        setState({ url, events })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        console.warn("[events] 다가오는 천문 현상을 받지 못했습니다:", error)
      })
    return () => controller.abort()
    // position은 url에 담겨 있다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url])

  return state.url === url ? state.events : []
}
