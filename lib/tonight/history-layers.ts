"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react"

/**
 * 화면 위에 겹쳐 여는 것. 후기 탭(뒤로 가면 그 전에 보던 탭으로 돌아간다), 장소 화면(좁은 화면에서 목록을 덮는다),
 * 후기 화면, 그 위의 프로필 화면(그 위로 시트가 열린다), 지도의 더 어두운 곳 찾기 모드, 화면 가득 펼친 지도,
 * 시트와 시트 위에 잠깐 띄우는
 * 패널(후기 시트의 새 장비 같은)
 */
export type Layer = "feed" | "detail" | "reviews" | "profile" | "finder" | "mapfull" | "sheet" | "panel"

/** 브라우저 기록의 한 칸이 몇 번째 층인지. 층을 열 때 쌓은 칸에만 있다 */
export function layerDepth(state: unknown): number {
  const depth = (state as { bbLayer?: unknown } | null)?.bbLayer
  return typeof depth === "number" && depth > 0 ? depth : 0
}

/**
 * 겹쳐 연 화면마다 브라우저 기록을 한 칸씩 쌓아서, 휴대폰의 뒤로 가기가 사이트를 떠나지 않고 맨 위의 층을 닫게 한다.
 * 칸마다 몇 번째 층인지 적어 두고, 뒤로 가서 닿은 칸보다 위에 있던 층을 `onBack`으로 닫는다.
 *
 * 화면의 버튼으로 층을 닫으면 쌓아 둔 칸도 되돌린다. 한 번의 동작에서 여러 층을 닫으면(달력에서 밤을 고르면 시트와
 * 장소 화면이 함께 닫힌다) 되돌릴 칸을 모아 두었다가 한 번에 되돌린다. 뒤로 가기를 연달아 부르면 브라우저마다 다르게 처리한다.
 * 되돌리기 전에 다시 층을 열면 새 칸을 쌓지 않고 되돌릴 칸 하나를 그대로 쓴다.
 *
 * `onBack`이 false를 돌려주면 그 층은 닫히지 않는다(후기의 사진을 올리는 중인 시트). 그 층의 칸을 다시 쌓아 둔다.
 */
export function useHistoryLayers(onBack: (layer: Layer) => boolean | void) {
  const layers = useRef<Layer[]>([])
  const pending = useRef(0)
  const onBackRef = useRef(onBack)
  onBackRef.current = onBack

  useEffect(() => {
    const onPopState = () => {
      const depth = layerDepth(window.history.state)
      while (layers.current.length > depth) {
        const layer = layers.current.pop()
        if (!layer) continue
        if (onBackRef.current(layer) === false) {
          layers.current.push(layer)
          window.history.pushState({ ...window.history.state, bbLayer: layers.current.length }, "")
          break
        }
      }
    }
    window.addEventListener("popstate", onPopState)
    return () => window.removeEventListener("popstate", onPopState)
  }, [])

  /** 층을 연다. 이미 열려 있으면(다른 시트로 바꾸거나 다른 장소를 고를 때) 칸을 더 쌓지 않는다 */
  const open = useCallback((layer: Layer) => {
    if (layers.current.includes(layer)) return
    layers.current.push(layer)
    if (pending.current > 0) {
      pending.current -= 1
      return
    }
    window.history.pushState({ ...window.history.state, bbLayer: layers.current.length }, "")
  }, [])

  /** 화면의 버튼으로 층을 닫을 때. 그 위에 열려 있던 층도 함께 닫히고, 쌓아 둔 칸을 되돌린다 */
  const close = useCallback((layer: Layer) => {
    const index = layers.current.lastIndexOf(layer)
    if (index < 0) return
    const above = layers.current.slice(index + 1)
    const steps = layers.current.length - index
    layers.current.length = index
    if (pending.current === 0) {
      queueMicrotask(() => {
        const count = pending.current
        pending.current = 0
        if (count > 0) window.history.go(-count)
      })
    }
    pending.current += steps
    for (const upper of above.reverse()) onBackRef.current(upper)
  }, [])

  /**
   * 열린 층을 모두 닫는다(머리의 로고). 위의 층부터 `onBack`으로 닫고, 쌓아 둔 칸을 한 번에 되돌린다.
   * 닫히지 않겠다는 층(`onBack`이 false)이 있으면 그 층과 그 아래는 그대로 둔다. 되돌릴 칸의 수를 돌려준다
   */
  const closeAll = useCallback((): number => {
    let steps = 0
    while (layers.current.length > 0) {
      const layer = layers.current[layers.current.length - 1]
      layers.current.pop()
      if (onBackRef.current(layer) === false) {
        layers.current.push(layer)
        break
      }
      steps += 1
    }
    if (steps === 0) return 0
    if (pending.current === 0) {
      queueMicrotask(() => {
        const count = pending.current
        pending.current = 0
        if (count > 0) window.history.go(-count)
      })
    }
    pending.current += steps
    return steps
  }, [])

  /**
   * 새로 고친 뒤 되살린 층을 다시 맡는다. 그 층의 칸은 새로 고치기 전에 쌓아 둔 것이 지금 칸이라 더 쌓지 않는다.
   * 그 위에 열려 있던 층(시트 같은)은 되살리지 않으므로 지금 칸을 그 층의 깊이로 고쳐 둔다
   */
  const restore = useCallback((layer: Layer) => {
    if (layers.current.includes(layer)) return
    layers.current.push(layer)
    window.history.replaceState({ ...window.history.state, bbLayer: layers.current.length }, "")
  }, [])

  return useMemo(() => ({ open, close, closeAll, restore }), [open, close, closeAll, restore])
}

/** 시트 위의 패널이 기록 칸을 쌓고 되돌리는 길. 앱이 `useHistoryLayers`의 "panel" 층으로 이어 준다 */
export interface PanelLayer {
  /** 패널을 연다. 뒤로 가기로 닫히면 `onBack`을 부른다. 돌려준 표는 닫을 때 넘긴다 */
  open: (onBack: () => void) => number
  /** 패널을 화면의 버튼으로 닫았을 때. 이미 뒤로 가기로 닫혔으면 아무것도 하지 않는다 */
  close: (token: number) => void
}

export const PanelLayerContext = createContext<PanelLayer | null>(null)

/**
 * 시트 위에 띄운 패널이 떠 있는 동안 기록 칸을 하나 쌓아서, 뒤로 가기가 시트가 아니라 패널만 닫게 한다.
 * 앱 밖에서 쓰면(이어 줄 앱이 없으면) 아무것도 하지 않는다.
 */
export function usePanelLayer(onBack: () => void) {
  const panel = useContext(PanelLayerContext)
  const onBackRef = useRef(onBack)
  onBackRef.current = onBack
  useEffect(() => {
    if (!panel) return
    const token = panel.open(() => onBackRef.current())
    return () => panel.close(token)
  }, [panel])
}
