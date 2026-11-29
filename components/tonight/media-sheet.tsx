"use client"

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react"
import { MediaFailed, mediaApi } from "@/lib/api/media"
import { FLAG_REASONS, gearDetail, shotText, type FlagReason } from "@/lib/tonight/media"
import { reportDateText, reportWhenText, type SpotReport } from "@/lib/tonight/reports"
import { ArrowIcon } from "./icons"
import { Sheet } from "./sheet"

interface MediaSheetProps {
  report: SpotReport
  index: number
  tonight: string
  /** 로그인했는지. 신고는 로그인해야 한다 */
  loggedIn: boolean
  /** 내 닉네임. 내 사진에는 신고 버튼을 두지 않는다 */
  myNickname: string | null
  onIndex: (index: number) => void
  onNeedLogin: () => void
  onFlagged: (result: "done" | "duplicate" | "failed", message?: string) => void
  onClose: () => void
}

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
 * 확대해 둔 동안과 영상의 재생 막대 위에서는 끌지 않는다. `offset`은 끄는 동안의 거리(px)이고 끌지 않으면 null이다
 */
function useSwipe(count: number, index: number, go: (next: number) => void) {
  const [offset, setOffset] = useState<number | null>(null)
  const start = useRef<{ id: number; x: number; y: number; t: number; axis: "x" | "y" | null; width: number } | null>(null)
  const pointers = useRef(new Set<number>())
  const end = () => {
    start.current = null
    setOffset(null)
  }
  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    pointers.current.add(event.pointerId)
    if (pointers.current.size > 1) return end()
    if (count < 2 || (event.pointerType === "mouse" && event.button !== 0)) return
    if ((window.visualViewport?.scale ?? 1) > 1.01) return
    const target = event.target as HTMLElement
    if (target.closest("button")) return
    if (target.tagName === "VIDEO" && event.clientY > target.getBoundingClientRect().bottom - 56) return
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
  return { offset, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel } }
}

/**
 * 후기의 사진이나 영상을 크게 연다. 영상은 소리와 함께 튼다. 장비와 촬영 정보, 글을 함께 보여 주고 신고를 받는다.
 * 신고는 내용 자체가 부적절할 때만 받으므로 사유도 그것만 고르게 한다.
 * 한 후기에 여럿이 붙었으면 휴대폰에서는 좌우로 끌어, PC에서는 양옆 화살표나 키보드의 ←, →로 넘긴다. 처음과 끝에서는 멈춘다.
 * 이웃한 사진은 미리 받아 두고, 영상은 넘어가면 멈춘다.
 */
export function MediaSheet({
  report,
  index,
  tonight,
  loggedIn,
  myNickname,
  onIndex,
  onNeedLogin,
  onFlagged,
  onClose,
}: MediaSheetProps) {
  const [flagging, setFlagging] = useState(false)
  const [busy, setBusy] = useState(false)
  const count = report.media.length
  const at = Math.max(0, Math.min(index, count - 1))
  const go = (next: number) => {
    if (next < 0 || next >= count || next === at) return
    setFlagging(false)
    onIndex(next)
  }
  const goRef = useRef(go)
  goRef.current = go
  const atRef = useRef(at)
  atRef.current = at
  const { offset, handlers } = useSwipe(count, at, go)
  // 키보드의 ←, →로도 넘긴다. 글을 쓰는 칸이나 영상 위에서는 그쪽의 키로 둔다
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
      const target = event.target as HTMLElement | null
      if (target?.closest?.("input, textarea, select, video, [contenteditable='true']")) return
      event.preventDefault()
      goRef.current(atRef.current + (event.key === "ArrowRight" ? 1 : -1))
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [])
  const media = report.media[at]
  if (!media) return null
  const shot = shotText(media.shot)
  const gear = media.gear ? [media.gear.name, gearDetail(media.gear)].filter(Boolean).join(" · ") : ""
  const mine = myNickname !== null && myNickname === report.nickname

  const flag = async (reason: FlagReason) => {
    if (busy) return
    setBusy(true)
    try {
      await mediaApi.flag(media.mediaId, reason)
      onFlagged("done")
    } catch (error) {
      if (error instanceof MediaFailed && error.status === 409) onFlagged("duplicate")
      else onFlagged("failed", error instanceof MediaFailed ? error.message : undefined)
    } finally {
      setBusy(false)
      setFlagging(false)
    }
  }

  return (
    <Sheet title={`${report.nickname}님의 ${media.kind === "VIDEO" ? "영상" : "사진"}`} onClose={onClose} wide>
      <figure className="media-view" data-kind={media.kind}>
        <div
          className="media-stage"
          role="group"
          aria-roledescription="슬라이드"
          aria-label={count > 1 ? `${at + 1} / ${count}` : undefined}
          data-dragging={offset !== null ? "true" : undefined}
          {...handlers}
        >
          <div className="media-track" style={{ transform: `translateX(calc(${-at * 100}% + ${offset ?? 0}px))` }}>
            {report.media.map((item, i) => (
              <div key={item.mediaId} className="media-slide" data-current={i === at ? "true" : undefined} aria-hidden={i !== at}>
                {item.kind === "VIDEO" && i === at ? (
                  // 지금 보는 영상만 영상으로 둔다. 넘어가면 사라지면서 멈춘다
                  <video src={item.url} poster={item.thumbUrl} controls autoPlay playsInline loop />
                ) : item.kind === "VIDEO" ? (
                  <img src={item.thumbUrl} alt="" draggable={false} />
                ) : (
                  // 이웃한 사진은 미리 받아 둔다. 넘길 때 빈 칸이 보이지 않게 한다
                  <img
                    src={item.url}
                    alt={i === at ? `${report.nickname}님이 ${reportDateText(report.nightDate, tonight)} 찍은 사진` : ""}
                    loading={Math.abs(i - at) <= 1 ? "eager" : "lazy"}
                    draggable={false}
                  />
                )}
              </div>
            ))}
          </div>
          {count > 1 ? (
            <>
              <button type="button" className="media-nav prev" aria-label="이전" disabled={at === 0} onClick={() => go(at - 1)}>
                <ArrowIcon />
              </button>
              <button type="button" className="media-nav next" aria-label="다음" disabled={at === count - 1} onClick={() => go(at + 1)}>
                <ArrowIcon />
              </button>
              <span className="media-count" aria-live="polite">{`${at + 1} / ${count}`}</span>
            </>
          ) : null}
        </div>
        <figcaption>
          <small>
            {reportWhenText(report, tonight)} · {report.nickname}
          </small>
          {gear ? <span className="media-gear">{gear}</span> : null}
          {shot ? <span className="media-shot">{shot}</span> : null}
          {report.text ? <p className="media-text">{report.text}</p> : null}
        </figcaption>
      </figure>
      {count > 1 ? (
        <div className="media-dots" role="group" aria-label="사진 고르기">
          {report.media.map((item, i) => (
            <button key={item.mediaId} type="button" aria-label={`${i + 1}번째`} aria-pressed={i === at} onClick={() => go(i)} />
          ))}
        </div>
      ) : null}
      {mine ? null : flagging ? (
        <div className="q">
          <div className="ql">무엇이 문제인가요?</div>
          <div className="chips" role="group" aria-label="신고 사유">
            {FLAG_REASONS.map((item) => (
              <button key={item.value} type="button" disabled={busy} onClick={() => void flag(item.value)}>
                {item.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="actions">
          <button
            type="button"
            className="btn ghost"
            onClick={() => (loggedIn ? setFlagging(true) : onNeedLogin())}
          >
            신고
          </button>
        </div>
      )}
    </Sheet>
  )
}
