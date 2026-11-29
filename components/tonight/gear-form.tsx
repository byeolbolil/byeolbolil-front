"use client"

import { useState, type FormEvent } from "react"
import { GEAR_FIELD_MAX, clip, type Gear } from "@/lib/tonight/media"

const EMPTY = { name: "", body: "", lens: "", extras: "" }
type Draft = typeof EMPTY

const FIELDS: ReadonlyArray<{ key: keyof Draft; label: string; placeholder: string }> = [
  { key: "name", label: "이름", placeholder: "A7M4 + 14mm" },
  { key: "body", label: "본체", placeholder: "폰 기종이나 카메라" },
  { key: "lens", label: "렌즈", placeholder: "14mm f/1.8" },
  { key: "extras", label: "그 밖의 장비", placeholder: "삼각대, 적도의, 필터" },
]

const toGear = (draft: Draft): Gear => ({
  name: clip(draft.name) ?? "",
  body: clip(draft.body),
  lens: clip(draft.lens),
  extras: clip(draft.extras),
})

interface GearFormProps {
  /** 고칠 묶음. 없으면 새 묶음이다 */
  initial?: Gear | null
  busy: boolean
  failure: string | null
  onSubmit: (gear: Gear) => void
  onCancel: () => void
}

/** 장비 묶음 하나를 적는 칸. 내 장비 시트와 후기 시트가 함께 쓴다 */
export function GearForm({ initial, busy, failure, onSubmit, onCancel }: GearFormProps) {
  const [draft, setDraft] = useState<Draft>(() =>
    initial ? { name: initial.name, body: initial.body ?? "", lens: initial.lens ?? "", extras: initial.extras ?? "" } : EMPTY,
  )
  const [missing, setMissing] = useState(false)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const gear = toGear(draft)
    if (!gear.name) {
      setMissing(true)
      return
    }
    setMissing(false)
    onSubmit(gear)
  }

  return (
    <form className="q gear-form" onSubmit={submit} noValidate aria-label={initial ? "장비 묶음 고치기" : "새 장비 묶음"}>
      {FIELDS.map((field) => (
        <label key={field.key} className="gear-field">
          <span>{field.label}</span>
          <input
            className="text-input"
            value={draft[field.key]}
            maxLength={GEAR_FIELD_MAX}
            placeholder={field.placeholder}
            onChange={(event) => setDraft((current) => ({ ...current, [field.key]: event.target.value }))}
          />
        </label>
      ))}
      {missing ? <p className="field-error">이름을 적어 주세요.</p> : failure ? <p className="field-error">{failure}</p> : null}
      <div className="actions">
        <button type="submit" className="btn primary" disabled={busy}>
          저장
        </button>
        <button type="button" className="btn ghost" disabled={busy} onClick={onCancel}>
          그만두기
        </button>
      </div>
    </form>
  )
}
