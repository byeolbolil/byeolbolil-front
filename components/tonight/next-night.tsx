"use client"

import type { AlertNotice } from "@/lib/tonight/alerts"
import { ALERT_NOTICE_TEXT } from "@/lib/tonight/alerts"
import type { NextNight } from "@/lib/tonight/next-night"
import { nightName, windowText } from "@/lib/tonight/time"
import type { NightPlace } from "@/lib/tonight/types"
import { levelText } from "@/lib/tonight/wording"
import { BellIcon, ChevronIcon } from "./icons"
import { Rating } from "./rating"

export interface NextNightAlert {
  /** 알림이 이미 켜져 있고 그 밤의 곳도 북마크해 두었으면 버튼을 두지 않는다 */
  hidden: boolean
  busy: boolean
  onPress: () => void
  /** 이 기기에서 알림을 켤 수 없을 때의 사정(아이폰 사파리 탭이면 홈 화면에 추가하는 법) */
  notice: AlertNotice | null
}

interface NextNightLineProps {
  next: NextNight
  tonightDate: string
  /** 그 밤의 가장 좋은 곳. 받기 전이거나 받지 못하면 없다 */
  place: NightPlace | null
  onOpen: (date: string) => void
  alert: NextNightAlert
}

/**
 * 별 보기 어려운 밤의 첫 화면에 두는 "다음 좋은 밤" 한 줄(백엔드 이슈 #51). 누르면 그 밤의 목록이 열린다. 이번 주에
 * 좋은 밤이 없으면 그렇다고만 적는다. 바로 아래에 달빛 달력 버튼이 있어 달 없는 밤은 거기서 찾는다.
 * 옆의 알림 받기는 로그인, 북마크, 알림 켜기로 이어진다.
 */
export function NextNightLine({ next, tonightDate, place, onOpen, alert }: NextNightLineProps) {
  if (next.kind === "unknown") return null
  const alertButton = alert.hidden ? null : (
    <button type="button" className="btn next-night-alert" onClick={alert.onPress} disabled={alert.busy} aria-busy={alert.busy}>
      <BellIcon filled={false} />
      알림 받기
    </button>
  )
  const notice = alert.notice ? (
    <p className="hint next-night-notice" role="status">
      {ALERT_NOTICE_TEXT[alert.notice]}
    </p>
  ) : null

  if (next.kind === "none") {
    return (
      <div className="next-night" data-kind="none">
        <div className="next-night-row">
          <p className="next-night-none">앞으로 7일 동안은 별 보기 좋은 밤이 없어요.</p>
          {alertButton}
        </div>
        {notice}
      </div>
    )
  }

  const name = nightName(next.date, tonightDate)
  return (
    <div className="next-night" data-kind="found">
      <div className="next-night-row">
        <button type="button" className="next-night-go" onClick={() => onOpen(next.date)}>
          <span>
            <small>다음 좋은 밤</small>
            <b>
              {name}은 {levelText(next.level)}
            </b>
            {place ? (
              <small>
                {place.name}
                {place.bestWindow ? `에서 ${windowText(place.bestWindow)}에 맑겠어요` : ""}
              </small>
            ) : null}
          </span>
          <Rating level={next.level} compact />
          <ChevronIcon />
        </button>
        {alertButton}
      </div>
      {notice}
    </div>
  )
}
