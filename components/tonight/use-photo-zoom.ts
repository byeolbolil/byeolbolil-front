"use client"

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react"
import {
  clampView,
  containSize,
  doubleTapScaleFor,
  isZoomed,
  KEY_STEP,
  maxScaleFor,
  panView,
  pinchView,
  toggleZoom,
  UNZOOMED,
  wheelFactor,
  zoomAt,
  type Point,
  type Size,
  type ZoomView,
} from "@/lib/tonight/zoom"

/** 두 번 누른 것으로 보는 사이(ms)와 거리(px). 브라우저가 두 번 누르기를 확대로 받던 때의 기준과 비슷하게 둔다 */
const DOUBLE_TAP_MS = 300
const DOUBLE_TAP_PX = 30
/** 이보다 많이 움직이면 누른 것이 아니라 끈 것이다 */
const TAP_SLOP_PX = 10

interface Geometry {
  center: Point
  frame: Size
  painted: Size
  max: number
  tapScale: number
}

/**
 * 큰 사진 보기에서 지금 사진을 확대하고 확대한 채로 옮긴다. 두 손가락으로 벌리기, 두 번 누르기(마우스는 한 번 누르기), 휠(트랙패드의 핀치는
 * ctrl+휠로 온다), 키보드의 +, -, 0을 받는다. 계산은 `lib/tonight/zoom.ts`에 있다.
 *
 * `stageRef`는 사진 틀(.media-stage)에 다는 ref이고, 지금 사진은 그 안의 `.media-slide[data-current] img`다.
 * `enabled`가 거짓이면(영상) 아무것도 받지 않는다. `resetKey`가 바뀌면(다른 사진으로 넘어가면) 1배로 돌아간다.
 */
export function usePhotoZoom(enabled: boolean, resetKey: unknown) {
  const [state, setState] = useState<{ view: ZoomView; animate: boolean }>({ view: UNZOOMED, animate: false })
  const [gesture, setGesture] = useState<"pan" | "pinch" | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const [stage, setStage] = useState<HTMLDivElement | null>(null)
  const stageCallback = (node: HTMLDivElement | null) => {
    stageRef.current = node
    setStage(node)
  }
  const viewRef = useRef<ZoomView>(UNZOOMED)
  const enabledRef = useRef(enabled)
  enabledRef.current = enabled
  const pointers = useRef(new Map<number, Point>())
  const pinch = useRef<{ start: ZoomView; center: Point; distance: number } | null>(null)
  const pan = useRef<{ id: number; x: number; y: number; start: ZoomView } | null>(null)
  const tap = useRef<{ id: number; x: number; y: number } | null>(null)
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null)

  const apply = (view: ZoomView, animate = false) => {
    viewRef.current = view
    setState({ view, animate })
  }

  /** 지금 사진의 틀과 그려진 크기. 사진은 틀 가운데에 놓이므로 틀의 가운데가 확대의 원점이다 */
  const geometry = (): Geometry | null => {
    const slide = stageRef.current?.querySelector<HTMLElement>(".media-slide[data-current]")
    const img = slide?.querySelector("img")
    if (!slide || !img) return null
    const rect = slide.getBoundingClientRect()
    const natural = { width: img.naturalWidth, height: img.naturalHeight }
    const painted = containSize(natural, { width: img.offsetWidth, height: img.offsetHeight })
    return {
      center: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
      frame: { width: rect.width, height: rect.height },
      painted,
      max: maxScaleFor(natural, painted),
      tapScale: doubleTapScaleFor(natural, painted),
    }
  }
  const relative = (geo: Geometry, point: Point): Point => ({ x: point.x - geo.center.x, y: point.y - geo.center.y })
  const twoFingers = (geo: Geometry) => {
    const [a, b] = [...pointers.current.values()]
    return {
      center: relative(geo, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }),
      distance: Math.hypot(a.x - b.x, a.y - b.y),
    }
  }
  const startPan = (id: number, point: Point) => {
    pan.current = { id, x: point.x, y: point.y, start: viewRef.current }
    setGesture("pan")
  }
  const stopAll = () => {
    pointers.current.clear()
    pinch.current = null
    pan.current = null
    tap.current = null
    lastTap.current = null
    setGesture(null)
  }

  // 다른 사진으로 넘어가면 1배로 돌아간다
  useEffect(() => {
    stopAll()
    apply(UNZOOMED, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey])

  // 휠은 React의 onWheel이 passive라 기본 동작(페이지 확대, 스크롤)을 막지 못한다. 직접 passive: false로 단다
  useEffect(() => {
    if (!stage) return
    const onWheel = (event: WheelEvent) => {
      if (!enabledRef.current) return
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1)
      // 1배에서 휠을 내리면 줄일 것이 없으니 시트를 스크롤하게 둔다. ctrl+휠(트랙패드 핀치)은 페이지 확대를 늘 막는다
      if (!event.ctrlKey && delta > 0 && !isZoomed(viewRef.current)) return
      event.preventDefault()
      const geo = geometry()
      if (!geo) return
      const view = viewRef.current
      apply(zoomAt(view, view.scale * wheelFactor(delta), relative(geo, { x: event.clientX, y: event.clientY }), geo.painted, geo.frame, geo.max))
    }
    // iOS Safari는 두 손가락 확대를 페이지 확대로 먼저 가져간다. 사진 위에서는 막고 사진이 받는다
    const onGesture = (event: Event) => {
      if (enabledRef.current) event.preventDefault()
    }
    stage.addEventListener("wheel", onWheel, { passive: false })
    stage.addEventListener("gesturestart", onGesture, { passive: false })
    stage.addEventListener("gesturechange", onGesture, { passive: false })
    return () => {
      stage.removeEventListener("wheel", onWheel)
      stage.removeEventListener("gesturestart", onGesture)
      stage.removeEventListener("gesturechange", onGesture)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage])

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (!enabled) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    if ((event.target as HTMLElement).closest("button")) return
    const point = { x: event.clientX, y: event.clientY }
    pointers.current.set(event.pointerId, point)
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // 붙잡지 못해도 같은 요소 위에서는 계속 받는다
    }
    if (pointers.current.size === 2) {
      const geo = geometry()
      pan.current = null
      tap.current = null
      lastTap.current = null
      if (!geo) return
      pinch.current = { start: viewRef.current, ...twoFingers(geo) }
      setGesture("pinch")
      return
    }
    if (pointers.current.size > 2) return
    tap.current = { id: event.pointerId, ...point }
    if (isZoomed(viewRef.current)) startPan(event.pointerId, point)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (!pointers.current.has(event.pointerId)) return
    const point = { x: event.clientX, y: event.clientY }
    pointers.current.set(event.pointerId, point)
    if (tap.current?.id === event.pointerId && Math.hypot(point.x - tap.current.x, point.y - tap.current.y) > TAP_SLOP_PX) {
      tap.current = null
      lastTap.current = null
    }
    const geo = pinch.current || pan.current ? geometry() : null
    if (!geo) return
    if (pinch.current && pointers.current.size >= 2) {
      apply(pinchView(pinch.current.start, pinch.current, twoFingers(geo), geo.painted, geo.frame, geo.max))
    } else if (pan.current?.id === event.pointerId) {
      apply(panView(pan.current.start, point.x - pan.current.x, point.y - pan.current.y, geo.painted, geo.frame, geo.max))
    }
  }

  const onPointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.delete(event.pointerId)
    if (pinch.current) {
      if (pointers.current.size >= 2) return
      pinch.current = null
      setGesture(null)
      // 한 손가락을 남기고 떼면 그 손가락으로 이어서 옮긴다
      const [rest] = [...pointers.current.entries()]
      if (rest && isZoomed(viewRef.current)) startPan(rest[0], rest[1])
      return
    }
    if (pan.current?.id === event.pointerId) {
      pan.current = null
      setGesture(null)
    }
    const down = tap.current
    tap.current = null
    if (down?.id !== event.pointerId) return
    const before = lastTap.current
    const now = { t: event.timeStamp, x: event.clientX, y: event.clientY }
    // 마우스는 확대 커서를 보고 한 번 누르면 확대된다고 여긴다. 끌어서 옮긴 것은 위에서 누르기에서 빠진다
    if (event.pointerType === "mouse") {
      lastTap.current = null
      const geo = geometry()
      if (geo) apply(toggleZoom(viewRef.current, geo.tapScale, relative(geo, now), geo.painted, geo.frame, geo.max), true)
      return
    }
    if (before && now.t - before.t < DOUBLE_TAP_MS && Math.hypot(now.x - before.x, now.y - before.y) < DOUBLE_TAP_PX) {
      lastTap.current = null
      const geo = geometry()
      if (geo) apply(toggleZoom(viewRef.current, geo.tapScale, relative(geo, now), geo.painted, geo.frame, geo.max), true)
      return
    }
    lastTap.current = now
  }

  const onPointerCancel = (event: ReactPointerEvent<HTMLElement>) => {
    if (!pointers.current.has(event.pointerId)) return
    stopAll()
    // 손짓이 끊겨도 지금 배율은 그대로 두되, 범위 밖에 있으면 안으로 들인다
    const geo = geometry()
    if (geo) apply(clampView(viewRef.current, geo.painted, geo.frame, geo.max))
  }

  /** 키보드의 +, -, 0. 틀의 가운데를 기준으로 한다 */
  const key = (which: "in" | "out" | "reset") => {
    if (!enabledRef.current) return false
    if (which === "reset") {
      apply(UNZOOMED, true)
      return true
    }
    const geo = geometry()
    if (!geo) return false
    const view = viewRef.current
    const next = which === "in" ? view.scale * KEY_STEP : view.scale / KEY_STEP
    apply(zoomAt(view, next, { x: 0, y: 0 }, geo.painted, geo.frame, geo.max), true)
    return true
  }

  return {
    view: state.view,
    animate: state.animate,
    zoomed: isZoomed(state.view),
    gesture,
    stageRef: stageCallback,
    key,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel },
  }
}
