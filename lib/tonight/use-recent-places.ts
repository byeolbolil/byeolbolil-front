"use client"

import { useCallback, useSyncExternalStore } from "react"
import { addRecent, parseRecent, removeRecent, type SearchChoice } from "./recent-places"

const STORAGE_KEY = "byeolbolil:recent-places"
const EMPTY: SearchChoice[] = []

const listeners = new Set<() => void>()
let cachedRaw: string | null | undefined
let cached: SearchChoice[] = EMPTY
/** 저장하지 못한 뒤로는 이번 화면의 기억만 쓴다 */
let memoryOnly = false

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY)
  } catch {
    // 사생활 보호 창처럼 저장소를 막아 둔 브라우저에서는 기록 없이 쓴다
    return null
  }
}

function snapshot(): SearchChoice[] {
  if (memoryOnly) return cached
  const raw = readRaw()
  if (raw !== cachedRaw) {
    cachedRaw = raw
    cached = parseRecent(raw)
  }
  return cached
}

function write(list: SearchChoice[]) {
  try {
    if (list.length === 0) window.localStorage.removeItem(STORAGE_KEY)
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    // 저장하지 못해도 이번 화면에서는 고른 대로 보인다
    memoryOnly = true
    cached = list
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  // 다른 탭에서 고친 기록도 따라간다
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) listener()
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", onStorage)
  }
}

/** 최근에 고른 곳과 그것을 고치는 함수. 서버 렌더링에서는 빈 목록이다 */
export function useRecentPlaces() {
  const list = useSyncExternalStore(subscribe, snapshot, () => EMPTY)
  const add = useCallback((choice: SearchChoice) => write(addRecent(snapshot(), choice)), [])
  const remove = useCallback((choice: SearchChoice) => write(removeRecent(snapshot(), choice)), [])
  const clear = useCallback(() => write([]), [])
  return { list, add, remove, clear }
}
