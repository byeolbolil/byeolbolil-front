"use client"

import { useEffect, useRef, useState, type FormEvent, type Ref } from "react"
import { usePanelLayer } from "@/lib/tonight/history-layers"
import { GEAR_FIELD_MAX, clip, type Gear } from "@/lib/tonight/media"
import { CloseIcon } from "./icons"

const EMPTY = { name: "", body: "", lens: "", extras: "" }
type Draft = typeof EMPTY

const toGear = (draft: Draft): Gear => ({
  name: clip(draft.name) ?? "",
  body: clip(draft.body),
  lens: clip(draft.lens),
  extras: clip(draft.extras),
})

interface GearPanelProps {
  /** 있는 장비를 고치는 중이면 true. 제목이 달라진다 */
  editing: boolean
  /** 처음 채울 값. 새 장비는 고른 사진의 촬영 정보로 채운다 */
  initial?: Gear | null
  busy: boolean
  failure: string | null
  onSubmit: (gear: Gear) => void
  onCancel: () => void
}

/**
 * 장비 하나를 적는 패널. 열려 있는 시트 위에 뜨고, 좁은 화면에서는 화면 위쪽에 붙어서 키보드가 올라와도 저장 버튼이
 * 가려지지 않는다. 저장 버튼은 머리에 둔다. 바깥을 누르거나 Esc나 뒤로 가기를 누르면 패널만 닫히고 아래 시트는 그대로다.
 * 후기 시트와 내 장비 시트가 함께 쓴다. 이름만 적으면 된다.
 */
export function GearPanel({ editing, initial, busy, failure, onSubmit, onCancel }: GearPanelProps) {
  const [draft, setDraft] = useState<Draft>(() =>
    initial ? { name: initial.name, body: initial.body ?? "", lens: initial.lens ?? "", extras: initial.extras ?? "" } : EMPTY,
  )
  const [missing, setMissing] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)
  const headRef = useRef<HTMLHeadingElement>(null)
  const onCancelRef = useRef(onCancel)
  onCancelRef.current = onCancel
  usePanelLayer(onCancel)

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    // 손가락으로 쓰는 화면에서는 이름 칸에 초점을 두지 않는다. 채워 둔 이름 그대로 저장할 때 키보드가 먼저 올라오지 않게 한다
    const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false
    if (coarse) headRef.current?.focus()
    else nameRef.current?.focus()
    // 아래 시트의 Esc보다 먼저 받아서 패널만 닫는다
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      event.stopPropagation()
      onCancelRef.current()
    }
    window.addEventListener("keydown", onKeyDown, true)
    return () => {
      window.removeEventListener("keydown", onKeyDown, true)
      previous?.focus()
    }
  }, [])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const gear = toGear(draft)
    if (!gear.name) {
      setMissing(true)
      nameRef.current?.focus()
      return
    }
    setMissing(false)
    onSubmit(gear)
  }
  const field = (key: keyof Draft, label: string, placeholder: string, ref?: Ref<HTMLInputElement>) => (
    <label className="gear-field">
      <span>{label}</span>
      <input
        ref={ref}
        className="text-input"
        value={draft[key]}
        maxLength={GEAR_FIELD_MAX}
        placeholder={placeholder}
        aria-invalid={key === "name" && missing ? true : undefined}
        onChange={(event) => {
          const value = event.target.value
          setDraft((current) => ({ ...current, [key]: value }))
          if (key === "name" && value.trim()) setMissing(false)
        }}
      />
    </label>
  )
  const title = editing ? "장비 수정" : "새 장비"

  return (
    <div
      className="gear-panel-back"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel()
      }}
    >
      <form className="gear-panel" role="dialog" aria-modal="true" aria-label={title} onSubmit={submit} noValidate>
        <div className="gear-panel-head">
          <h2 ref={headRef} tabIndex={-1}>
            {title}
          </h2>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? "저장 중" : "저장"}
          </button>
          <button type="button" className="x-btn" aria-label="닫기" disabled={busy} onClick={onCancel}>
            <CloseIcon />
          </button>
        </div>
        {field("name", "이름", "이전 폰, A7M4 + 14mm", nameRef)}
        {missing ? <p className="field-error">이름을 적어 주세요.</p> : failure ? <p className="field-error">{failure}</p> : null}
        <div className="gear-pair">
          {field("body", "본체", "휴대폰 기종이나 카메라")}
          {field("lens", "렌즈", "14mm f/1.8")}
        </div>
        {field("extras", "그 밖의 장비", "삼각대, 적도의, 필터")}
      </form>
    </div>
  )
}
