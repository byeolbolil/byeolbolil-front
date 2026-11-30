"use client"

import { useState } from "react"
import { gradeChip, gradeName, SKY_GRADES, tagName, toggle, type MapFilter } from "@/lib/tonight/map-filter"
import type { SpotTag } from "@/lib/tonight/types"

interface MapFilterControlProps {
  filter: MapFilter
  onChange: (filter: MapFilter) => void
  /** 고를 수 있는 태그. 비어 있으면 태그 줄을 두지 않는다 */
  tags: readonly SpotTag[]
}

/**
 * 지도 조작부의 걸러 보기. 깔때기 버튼을 누르면 하늘 단계와 태그 버튼이 펼쳐진다. 고른 것이 있으면 버튼에 그 수를 적는다.
 * 무엇을 거르는지는 버튼 이름으로 읽혀서 따로 설명하지 않는다.
 */
export function MapFilterControl({ filter, onChange, tags }: MapFilterControlProps) {
  const [open, setOpen] = useState(false)
  const chosen = filter.grades.length + filter.tags.length

  return (
    <div className="map-filter">
      <button
        type="button"
        className="map-filter-toggle"
        aria-label="명소 걸러 보기"
        aria-expanded={open}
        data-active={chosen > 0 ? "true" : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" />
        </svg>
        {chosen > 0 ? <span>{chosen}</span> : null}
      </button>
      {open ? (
        <div className="map-filter-panel">
          <div className="map-filter-group" role="group" aria-label="하늘">
            {SKY_GRADES.map((grade) => (
              <button
                key={grade}
                type="button"
                aria-pressed={filter.grades.includes(grade)}
                title={gradeName(grade)}
                onClick={() => onChange({ ...filter, grades: toggle(filter.grades, grade) })}
              >
                {gradeChip(grade)}
              </button>
            ))}
          </div>
          {tags.length > 0 ? (
            <div className="map-filter-group" role="group" aria-label="태그">
              {tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={filter.tags.includes(tag)}
                  onClick={() => onChange({ ...filter, tags: toggle(filter.tags, tag) })}
                >
                  {tagName(tag)}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
