"use client"

import { useRef, type ChangeEvent } from "react"
import { MEDIA_ACCEPT, shotText, type ReportMedia, type ShotInfo } from "@/lib/tonight/media"
import type { PreparedMedia } from "@/lib/tonight/media-files"

/** 이번에 고른 파일 하나. 줄이고 시험하는 동안은 preparing이다 */
export interface PickedMedia {
  key: string
  name: string
  kind: "PHOTO" | "VIDEO"
  status: "preparing" | "ready" | "problem"
  problem?: string
  prepared?: PreparedMedia
  /** 작은 사진의 주소(브라우저 안). 준비가 끝나야 생긴다 */
  previewUrl?: string
  shot?: ShotInfo | null
  /** 남기기를 누른 뒤 올리는 단계. 올리기 전에는 없다 */
  upload?: "waiting" | "uploading" | "done" | "failed"
  /** 올라간 정도(0~1) */
  progress?: number
}

/** 올리는 단계의 짧은 글 */
function uploadText(item: PickedMedia): string {
  if (item.upload === "waiting") return "기다리는 중"
  if (item.upload === "uploading") return `올리는 중 ${Math.round((item.progress ?? 0) * 100)}%`
  if (item.upload === "done") return "올렸어요"
  return "올리지 못했어요"
}

interface ReportMediaPickerProps {
  /** 이미 붙어 있는 것 가운데 빼지 않은 것 */
  attached: ReportMedia[]
  picked: PickedMedia[]
  /** 더 고를 수 있는 수 */
  room: number
  disabled: boolean
  onPick: (files: File[]) => void
  onRemoveAttached: (mediaId: number) => void
  onRemovePicked: (key: string) => void
}

/**
 * 후기 시트의 사진과 영상 칸. 이미 붙은 것과 이번에 고른 것을 나란히 보여 주고, 고른 사진은 읽은 촬영 정보를 함께 보여 준다.
 * 영상이 이 브라우저에서 재생되지 않으면 그 자리에 까닭을 적고 올리지 않는다.
 */
export function ReportMediaPicker({
  attached,
  picked,
  room,
  disabled,
  onPick,
  onRemoveAttached,
  onRemovePicked,
}: ReportMediaPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ""
    if (files.length) onPick(files)
  }

  return (
    <div className="q media-picker">
      <div className="ql">사진과 영상</div>
      {attached.length + picked.length > 0 ? (
        <ul className="media-pick">
          {attached.map((media) => (
            <li key={`a${media.mediaId}`} data-kind={media.kind}>
              <img src={media.thumbUrl} alt="" />
              <span className="media-pick-text">
                {media.hidden ? <small className="media-hidden">신고가 쌓여 가려졌어요</small> : null}
                {media.shot ? <small>{shotText(media.shot)}</small> : null}
              </span>
              <button type="button" className="btn ghost" disabled={disabled} onClick={() => onRemoveAttached(media.mediaId)}>
                빼기
              </button>
            </li>
          ))}
          {picked.map((item) => (
            <li key={item.key} data-kind={item.kind} data-status={item.status} data-upload={item.upload}>
              {item.previewUrl ? <img src={item.previewUrl} alt="" /> : <span className="media-pick-blank" />}
              <span className="media-pick-text">
                <span className="media-pick-name">{item.name}</span>
                {item.status === "preparing" ? <small>{item.kind === "VIDEO" ? "재생되는지 보는 중" : "줄이는 중"}</small> : null}
                {item.status === "problem" ? <small className="field-error">{item.problem}</small> : null}
                {item.status === "ready" && item.shot ? <small className="media-shot">{shotText(item.shot)}</small> : null}
                {item.upload ? (
                  <small className={item.upload === "failed" ? "media-upload field-error" : "media-upload"}>{uploadText(item)}</small>
                ) : null}
                {item.upload === "uploading" || item.upload === "waiting" ? (
                  <span className="media-upload-bar" aria-hidden="true">
                    <span style={{ transform: `scaleX(${item.progress ?? 0})` }} />
                  </span>
                ) : null}
              </span>
              {item.upload === "done" ? null : (
                <button type="button" className="btn ghost" disabled={disabled} onClick={() => onRemovePicked(item.key)}>
                  빼기
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      <input
        ref={inputRef}
        type="file"
        accept={MEDIA_ACCEPT}
        multiple
        hidden
        aria-label="사진이나 영상 고르기"
        onChange={choose}
      />
      <button type="button" className="btn media-add" disabled={disabled || room <= 0} onClick={() => inputRef.current?.click()}>
        사진이나 영상 고르기
      </button>
    </div>
  )
}
