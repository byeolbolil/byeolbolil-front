"use client"

import { useEffect, useState } from "react"
import { fetchSpotAbout, type SpotAbout } from "@/lib/tonight/spots"
import type { ClosureNotice } from "@/lib/tonight/types"
import { monthDayText } from "@/lib/tonight/week"
import { AlertIcon, ExternalIcon } from "./icons"
import { PlaceAbout } from "./place-about"
import { Sheet } from "./sheet"

/** 길이 막힌 명소 하나. 지도의 막힌 표식, 공유 주소, 후기에서 연다 */
export interface ClosureTarget {
  name: string
  closedFrom: string
  closedUntil: string
  notice?: ClosureNotice
  /** 명소 ID와 좌표. 있으면 경고 아래에 명소 소개를 받아 보여 준다 */
  spotId?: number
  latitude?: number
  longitude?: number
}

/** 막힌 명소의 소개. 밤 추천에는 실려 오지 않아서 창을 열 때 받는다. 받지 못하면 경고만 남는다 */
function useSpotAbout(target: ClosureTarget): SpotAbout | null {
  const [about, setAbout] = useState<SpotAbout | null>(null)
  const { spotId, latitude, longitude } = target
  useEffect(() => {
    setAbout(null)
    if (spotId == null || latitude == null || longitude == null) return
    const controller = new AbortController()
    fetchSpotAbout(spotId, { lat: latitude, lon: longitude }, controller.signal)
      .then(setAbout)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) console.warn("[spots] 명소 소개를 받지 못했습니다:", error)
      })
    return () => controller.abort()
  }, [spotId, latitude, longitude])
  return about
}

interface ClosureSheetProps {
  target: ClosureTarget
  onClose: () => void
}

/**
 * 겨울 통제로 길이 막힌 명소의 경고창. 올겨울 공지가 있으면 경고 색 면으로 크게 알리고 공지로 가는 버튼을 둔다.
 * 공지를 찾지 못해 예년 날짜로 잡은 기간이면 같은 자리에 테두리만 두고, 가기 전에 확인하라고 쓴다.
 * 길이 막혀도 어떤 곳인지는 볼 수 있게 경고 아래에 명소 소개(가는 법, 서는 자리, 영상, 읽을 글)를 둔다.
 */
export function ClosureSheet({ target, onClose }: ClosureSheetProps) {
  const from = monthDayText(target.closedFrom)
  const until = monthDayText(target.closedUntil)
  const { notice } = target
  const about = useSpotAbout(target)
  return (
    <Sheet title={target.name} onClose={onClose}>
      {notice ? (
        <div className="closure strong" role="alert">
          <AlertIcon />
          <strong>지금은 길이 막혀 있어요</strong>
          <p>
            {from}부터 {until}까지 차가 올라갈 수 없어요.
          </p>
          <a className="btn closure-go" href={notice.url} target="_blank" rel="noopener noreferrer">
            통제 공지 보기 <ExternalIcon />
          </a>
          <small>{notice.title}</small>
        </div>
      ) : (
        <div className="closure" role="status">
          <AlertIcon />
          <strong>겨울에 길이 막히는 곳이에요</strong>
          <p>
            예년에는 {from}부터 {until}까지 막혔어요. 올겨울 공지는 찾지 못했으니 가기 전에 확인하세요.
          </p>
        </div>
      )}
      {about ? <PlaceAbout name={target.name} {...about} /> : null}
    </Sheet>
  )
}
