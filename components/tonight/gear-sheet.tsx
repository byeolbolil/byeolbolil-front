"use client"

import { useEffect, useState } from "react"
import { gearApi } from "@/lib/api/gear"
import { MediaFailed } from "@/lib/api/media"
import { gearDetail, type Gear, type GearSet } from "@/lib/tonight/media"
import { GearPanel } from "./gear-form"
import { PencilIcon, TrashIcon } from "./icons"
import { Sheet } from "./sheet"

interface GearSheetProps {
  onClose: () => void
}

/**
 * 내 장비 묶음. 사진을 올릴 때 고른다. 고치거나 지워도 이미 올린 사진의 장비 표시는 그대로다.
 * 새로 적거나 고칠 때는 후기 시트와 같은 장비 패널을 시트 위에 띄운다.
 */
export function GearSheet({ onClose }: GearSheetProps) {
  const [sets, setSets] = useState<GearSet[] | null>(null)
  const [editing, setEditing] = useState<number | "new" | null>(null)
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
    setFailure(null)
  }
  const startEdit = (set: GearSet) => {
    setEditing(set.gearSetId)
    setFailure(null)
  }

  const submit = async (gear: Gear) => {
    if (busy || editing === null) return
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
      setFailure(error instanceof MediaFailed && error.message ? error.message : "저장하지 못했어요. 잠시 뒤에 다시 시도해 주세요.")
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
      setFailure("삭제하지 못했어요. 잠시 뒤에 다시 시도해 주세요.")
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
              <button type="button" className="btn tool" disabled={busy} onClick={() => startEdit(set)}>
                <PencilIcon />
                수정
              </button>
              <button type="button" className="btn tool danger" disabled={busy} onClick={() => void remove(set.gearSetId)}>
                <TrashIcon />
                삭제
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {failure && editing === null ? <p className="field-error">{failure}</p> : null}
      <div className="actions">
        <button type="button" className="btn" disabled={sets === null || busy} onClick={startNew}>
          + 새 장비
        </button>
      </div>
      {editing !== null ? (
        <GearPanel
          key={editing}
          editing={editing !== "new"}
          initial={editing === "new" ? null : sets?.find((set) => set.gearSetId === editing)}
          busy={busy}
          failure={failure}
          onSubmit={(gear) => void submit(gear)}
          onCancel={() => {
            setEditing(null)
            setFailure(null)
          }}
        />
      ) : null}
    </Sheet>
  )
}
