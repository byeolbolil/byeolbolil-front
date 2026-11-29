"use client"

import { useEffect, useRef, useState } from "react"
import { MediaFailed, mediaApi } from "@/lib/api/media"
import { FLAG_REASONS, gearDetail, shotText, type FlagReason } from "@/lib/tonight/media"
import type { GalleryItem } from "@/lib/tonight/photo-summary"
import { reportDateText, reportWhenText } from "@/lib/tonight/reports"
import { ArrowIcon } from "./icons"
import { Sheet } from "./sheet"
import { useSwipe } from "./use-swipe"

interface MediaSheetProps {
  /** 넘겨 볼 사진과 영상. 후기 하나의 것이거나(`slidesOf`) 장소의 사진 격자 전체(`galleryOf`)다 */
  items: GalleryItem[]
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

/**
 * 후기의 사진이나 영상을 크게 연다. 영상은 소리와 함께 튼다. 장비와 촬영 정보, 글을 함께 보여 주고 신고를 받는다.
 * 신고는 내용 자체가 부적절할 때만 받으므로 사유도 그것만 고르게 한다.
 * 후기 하나의 것만 넘길 수도, 장소의 사진 격자처럼 여러 후기의 사진을 이어 넘길 수도 있다. 글과 닉네임은 지금 칸의 후기 것이다.
 * 여럿이면 휴대폰에서는 좌우로 끌어, PC에서는 양옆 화살표나 키보드의 ←, →로 넘긴다. 처음과 끝에서는 멈춘다.
 * 이웃한 사진은 미리 받아 두고, 영상은 넘어가면 멈춘다.
 */
export function MediaSheet({
  items,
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
  const count = items.length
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
  const item = items[at]
  const report = item?.report
  const media = report?.media[item.mediaIndex]
  if (!report || !media) return null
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
            {items.map((slide, i) => {
              const item = slide.report.media[slide.mediaIndex]
              return (
              <div key={`${slide.report.reportId}/${item.mediaId}`} className="media-slide" data-current={i === at ? "true" : undefined} aria-hidden={i !== at}>
                {item.kind === "VIDEO" && i === at ? (
                  // 지금 보는 영상만 영상으로 둔다. 넘어가면 사라지면서 멈춘다
                  <video src={item.url} poster={item.thumbUrl} controls autoPlay playsInline loop />
                ) : item.kind === "VIDEO" ? (
                  <img src={item.thumbUrl} alt="" draggable={false} />
                ) : (
                  // 이웃한 사진은 미리 받아 둔다. 넘길 때 빈 칸이 보이지 않게 한다
                  <img
                    src={item.url}
                    alt={i === at ? `${slide.report.nickname}님이 ${reportDateText(slide.report.nightDate, tonight)} 찍은 사진` : ""}
                    loading={Math.abs(i - at) <= 1 ? "eager" : "lazy"}
                    draggable={false}
                  />
                )}
              </div>
              )
            })}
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
      {/* 장소의 사진을 모두 넘길 때는 점이 너무 많아진다. 그때는 위의 "3 / 24"만 둔다 */}
      {count > 1 && count <= 10 ? (
        <div className="media-dots" role="group" aria-label="사진 고르기">
          {items.map((slide, i) => (
            <button key={`${slide.report.reportId}/${slide.mediaIndex}`} type="button" aria-label={`${i + 1}번째`} aria-pressed={i === at} onClick={() => go(i)} />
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
