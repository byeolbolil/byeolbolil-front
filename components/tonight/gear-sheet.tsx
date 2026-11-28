"use client"

import { useEffect, useState, type FormEvent } from "react"
import { gearApi } from "@/lib/api/gear"
import { MediaFailed } from "@/lib/api/media"
import { GEAR_FIELD_MAX, clip, gearDetail, type Gear, type GearSet } from "@/lib/tonight/media"
import { Sheet } from "./sheet"

interface GearSheetProps {
  onClose: () => void
}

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

/**
 * 내 장비 묶음. 사진을 올릴 때 고른다. 고치거나 지워도 이미 올린 사진의 장비 표시는 그대로다.
 */
export function GearSheet({ onClose }: GearSheetProps) {
  const [sets, setSets] = useState<GearSet[] | null>(null)
  const [editing, setEditing] = useState<number | "new" | null>(null)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  useEffect(() => {
    gearApi
      .list()
      .then(setSets)
      .catch(() => setSets([]))
  }, [])

  const startNew = () => {
    setEditing("new")
    setDraft(EMPTY)
    setFailure(null)
  }
  const startEdit = (set: GearSet) => {
    setEditing(set.gearSetId)
    setDraft({ name: set.name, body: set.body ?? "", lens: set.lens ?? "", extras: set.extras ?? "" })
    setFailure(null)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || editing === null) return
    const gear = toGear(draft)
    if (!gear.name) {
      setFailure("이름을 적어 주세요.")
      return
    }
    setBusy(true)
    setFailure(null)
    try {
      if (editing === "new") {
        const created = await gearApi.create(gear)
        setSets((current) => [...(current ?? []), created])
      } else {
        const updated = await gearApi.update(editing, gear)
        setSets((current) => (current ?? []).map((set) => (set.gearSetId === updated.gearSetId ? updated : set)))
      }
      setEditing(null)
    } catch (error) {
      setFailure(error instanceof MediaFailed && error.message ? error.message : "저장하지 못했어요. 잠시 뒤에 다시 해 주세요.")
    } finally {
      setBusy(false)
    }
  }

  const remove = async (gearSetId: number) => {
    if (busy) return
    setBusy(true)
    try {
      await gearApi.remove(gearSetId)
      setSets((current) => (current ?? []).filter((set) => set.gearSetId !== gearSetId))
      if (editing === gearSetId) setEditing(null)
    } catch {
      setFailure("지우지 못했어요. 잠시 뒤에 다시 해 주세요.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title="내 장비" onClose={onClose}>
      {sets && sets.length > 0 ? (
        <ul className="gear-list">
          {sets.map((set) => (
            <li key={set.gearSetId}>
              <span className="gear-name">
                <b>{set.name}</b>
                {gearDetail(set) ? <small>{gearDetail(set)}</small> : null}
              </span>
              <button type="button" className="btn ghost" disabled={busy} onClick={() => startEdit(set)}>
                고치기
              </button>
              <button type="button" className="btn ghost" disabled={busy} onClick={() => void remove(set.gearSetId)}>
                지우기
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {editing !== null ? (
        <form className="q gear-form" onSubmit={submit} noValidate>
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
          {failure ? <p className="field-error">{failure}</p> : null}
          <div className="actions">
            <button type="submit" className="btn primary" disabled={busy}>
              저장
            </button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => setEditing(null)}>
              그만두기
            </button>
          </div>
        </form>
      ) : (
        <div className="actions">
          <button type="button" className="btn" disabled={sets === null} onClick={startNew}>
            묶음 더하기
          </button>
        </div>
      )}
    </Sheet>
  )
}
