"use client"

import { useState } from "react"
import type { PhotoSummary } from "@/lib/tonight/photo-summary"
import { ArrowIcon, CameraIcon } from "./icons"
import { useSwipe } from "./use-swipe"

interface HeroPhotosProps {
  summary: PhotoSummary
  /** 밤 띠를 훑을 때 그 시각의 구름량(0~1)만큼 사진을 덮는다 */
  veil: number
  /** 사진을 누르거나 배지를 눌렀을 때. 장소 화면의 사진·후기 탭을 연다 */
  onOpen?: () => void
}

/** 장소 화면 맨 위에 넘겨 보는 사진 수 */
const HERO_PHOTOS = 5

/**
 * 장소 화면 맨 위의 사진. 다녀온 사람들이 올린 최근 사진을 좌우로 넘긴다(휴대폰은 끌어서, PC는 양옆 화살표로).
 * 구석에 모두 몇 장인지와 지금 사진을 찍은 사람을 적는다. 끌지 않고 누르면 사진·후기 탭이 열린다.
 * 사진 위의 등급과 이름은 아래쪽 그늘(`.shade`) 위에 놓여 밝은 사진에서도 읽힌다.
 */
export function HeroPhotos({ summary, veil, onOpen }: HeroPhotosProps) {
  const photos = summary.latest.slice(0, HERO_PHOTOS)
  const count = photos.length
  const [index, setIndex] = useState(0)
  const at = Math.min(index, count - 1)
  const go = (next: number) => {
    if (next >= 0 && next < count) setIndex(next)
  }
  const { offset, dragged, handlers } = useSwipe(count, at, go)
  const current = photos[at]

  return (
    <div
      className="hero-photos"
      data-dragging={offset !== null ? "true" : undefined}
      {...handlers}
      onClick={(event) => {
        if (dragged.current || (event.target as HTMLElement).closest("button")) return
        onOpen?.()
      }}
    >
      <div className="hero-track" style={{ transform: `translateX(calc(${-at * 100}% + ${offset ?? 0}px))` }}>
        {photos.map((photo, i) => (
          <img
            key={photo.mediaId}
            className="photo"
            src={photo.url}
            alt={i === at ? `${photo.nickname}님이 찍은 사진` : ""}
            aria-hidden={i !== at}
            // 이웃한 사진은 미리 받아 둔다. 넘길 때 빈 칸이 보이지 않게 한다
            loading={Math.abs(i - at) <= 1 ? "eager" : "lazy"}
            draggable={false}
          />
        ))}
      </div>
      <div className="veil" style={{ opacity: veil }} aria-hidden="true" />
      {count > 1 ? (
        <>
          <button type="button" className="media-nav prev" aria-label="이전 사진" disabled={at === 0} onClick={() => go(at - 1)}>
            <ArrowIcon />
          </button>
          <button type="button" className="media-nav next" aria-label="다음 사진" disabled={at === count - 1} onClick={() => go(at + 1)}>
            <ArrowIcon />
          </button>
          <span className="hero-dots" aria-hidden="true">
            {photos.map((photo, i) => (
              <i key={photo.mediaId} data-on={i === at ? "1" : undefined} />
            ))}
          </span>
        </>
      ) : null}
      <div className="hero-badge">
        <button type="button" className="hero-count" onClick={() => onOpen?.()} aria-label={`사진 ${summary.photoCount}장 모두 보기`}>
          <CameraIcon />
          사진 {summary.photoCount}
        </button>
        {current ? <span className="hero-by">{current.nickname}</span> : null}
      </div>
    </div>
  )
}
