"use client"

import { useState } from "react"
import { MediaFailed, mediaApi } from "@/lib/api/media"
import { FLAG_REASONS, gearDetail, shotText, type FlagReason } from "@/lib/tonight/media"
import { reportDateText, type SpotReport } from "@/lib/tonight/reports"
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

/**
 * 후기의 사진이나 영상을 크게 연다. 영상은 소리와 함께 튼다. 장비와 촬영 정보, 글을 함께 보여 주고 신고를 받는다.
 * 신고는 내용 자체가 부적절할 때만 받으므로 사유도 그것만 고르게 한다.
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
  const media = report.media[Math.min(index, report.media.length - 1)]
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
        {media.kind === "VIDEO" ? (
          <video key={media.mediaId} src={media.url} poster={media.thumbUrl} controls autoPlay playsInline loop />
        ) : (
          <img key={media.mediaId} src={media.url} alt={`${report.nickname}님이 ${reportDateText(report.nightDate, tonight)} 찍은 사진`} />
        )}
        <figcaption>
          <small>
            {reportDateText(report.nightDate, tonight)} · {report.nickname}
          </small>
          {gear ? <span className="media-gear">{gear}</span> : null}
          {shot ? <span className="media-shot">{shot}</span> : null}
          {report.text ? <p className="media-text">{report.text}</p> : null}
        </figcaption>
      </figure>
      {report.media.length > 1 ? (
        <div className="seg media-pages" role="group" aria-label="사진 고르기">
          {report.media.map((item, i) => (
            <button key={item.mediaId} type="button" aria-pressed={i === index} onClick={() => onIndex(i)}>
              {i + 1}
            </button>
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
