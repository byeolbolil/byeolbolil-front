"use client"

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react"

/** 손가락을 사진 폭의 이 비율보다 길게 끌고 놓으면 넘어간다. 그보다 짧아도 빠르게 튕기면 넘어간다 */
const SWIPE_RATIO = 0.2
/** 튕겼다고 보는 빠르기(px/ms) */
const FLICK_SPEED = 0.4
/** 가로로 끄는지 세로로 스크롤하는지 정하기 전에 기다리는 움직임(px) */
const DECIDE_PX = 8
/** 처음과 끝에서 더 끌면 손가락을 이 비율로만 따라온다 */
const EDGE_RESIST = 0.3

/**
 * 사진을 좌우로 끌어 넘긴다. 세로로 움직이면 페이지 스크롤에, 두 손가락이면 확대에 맡긴다(`touch-action: pan-y pinch-zoom`).
 * 확대해 둔 동안과 영상의 재생 막대 위에서는 끌지 않는다. 확대는 페이지를 키운 것일 수도, 사진 하나를 키운 것(`locked`)일
 * 수도 있다. `offset`은 끄는 동안의 거리(px)이고 끌지 않으면 null이다
 */
export function useSwipe(count: number, index: number, go: (next: number) => void, locked = false) {
  const [offset, setOffset] = useState<number | null>(null)
  const start = useRef<{ id: number; x: number; y: number; t: number; axis: "x" | "y" | null; width: number } | null>(null)
  const pointers = useRef(new Set<number>())
  /** 마지막 손짓이 가로로 끈 것이었는지. 끌고 놓은 뒤 따라오는 클릭을 누른 것으로 보지 않으려고 둔다 */
  const dragged = useRef(false)
  const end = () => {
    start.current = null
    setOffset(null)
  }
  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    pointers.current.add(event.pointerId)
    if (pointers.current.size > 1) return end()
    if (count < 2 || locked || (event.pointerType === "mouse" && event.button !== 0)) return
    if ((window.visualViewport?.scale ?? 1) > 1.01) return
    const target = event.target as HTMLElement
    if (target.closest("button")) return
    if (target.tagName === "VIDEO" && event.clientY > target.getBoundingClientRect().bottom - 56) return
    dragged.current = false
    start.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      t: event.timeStamp,
      axis: null,
      width: event.currentTarget.getBoundingClientRect().width || 1,
    }
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const from = start.current
    if (!from || from.id !== event.pointerId) return
    const dx = event.clientX - from.x
    const dy = event.clientY - from.y
    if (from.axis === null) {
      if (Math.abs(dx) < DECIDE_PX && Math.abs(dy) < DECIDE_PX) return
      from.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y"
      if (from.axis === "y") return end()
      dragged.current = true
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        // 붙잡지 못해도 같은 요소 위에서는 계속 받는다
      }
    }
    const atEdge = (dx > 0 && index === 0) || (dx < 0 && index === count - 1)
    setOffset(atEdge ? dx * EDGE_RESIST : dx)
  }
  const onPointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    pointers.current.delete(event.pointerId)
    const from = start.current
    if (!from || from.id !== event.pointerId) return
    if (from.axis === "x") {
      const dx = event.clientX - from.x
      const speed = Math.abs(dx) / Math.max(1, event.timeStamp - from.t)
      if (Math.abs(dx) > from.width * SWIPE_RATIO || (speed > FLICK_SPEED && Math.abs(dx) > DECIDE_PX * 2)) {
        const next = dx < 0 ? index + 1 : index - 1
        if (next >= 0 && next < count) go(next)
      }
    }
    end()
  }
  const onPointerCancel = (event: ReactPointerEvent<HTMLElement>) => {
    pointers.current.delete(event.pointerId)
    end()
  }
  return { offset, dragged, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel } }
}

