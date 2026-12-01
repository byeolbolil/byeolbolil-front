import { average, windowHours } from "@/lib/tonight/hours"
import { gradeShort } from "@/lib/tonight/map-filter"
import { joinParts, travelText } from "@/lib/tonight/place"
import { windowText } from "@/lib/tonight/time"
import type { NightHour, NightPlace } from "@/lib/tonight/types"
import { usePhotoSummary } from "@/lib/tonight/use-photo-summary"
import type { ReactNode } from "react"
import { noteText, patternText } from "@/lib/tonight/wording"
import { BookmarkIcon, CameraIcon } from "./icons"
import { Rating } from "./rating"

function stripColor(hour: NightHour): string | undefined {
  if (!hour.dark) return undefined
  if (hour.clear) return `color-mix(in oklch, var(--star) ${Math.round(30 + hour.score / 1.6)}%, transparent)`
  return `color-mix(in oklch, var(--cloud) ${Math.round(10 + hour.cloudCover / 3)}%, transparent)`
}

interface PlaceRowProps {
  place: NightPlace
  /** 지금 카드에 떠 있는 장소인지 */
  selected?: boolean
  /** 그 밤의 추천 순서. 순서가 뜻을 갖는 목록에서만 넘긴다 */
  rank?: number
  onOpen: (place: NightPlace) => void
}

/**
 * 목록 줄 왼쪽의 자리. 순위가 있는 줄은 옅은 칸 가운데에 순위를 적고, 빈 칸에 넣을 것(`empty`)을 따로 줄 수도 있다.
 * 예전에는 다녀온 사람의 사진을 이 칸에 넣었는데, 사진이 있는 줄과 없는 줄이 섞이면 목록이 어지러워서 사진은
 * 이름 옆의 작은 표시(`PhotoMark`)로만 알린다
 */
export function RowSlot({ rank, empty }: { rank?: number; empty?: ReactNode }) {
  return (
    <span className="row-rank row-slot" aria-label={rank === undefined ? undefined : `${rank}번째`}>
      {rank ?? empty}
    </span>
  )
}

/** 다녀온 사람이 올린 사진이 있는 명소면 이름 옆에 사진기와 장 수를 작게 적는다 */
export function PhotoMark({ spotId }: { spotId: number | undefined }) {
  const summary = usePhotoSummary(spotId)
  const count = summary?.photoCount ?? 0
  if (count <= 0) return null
  return (
    <span className="photo-mark" aria-label={`후기 사진 ${count}장`}>
      <CameraIcon />
      {count}
    </span>
  )
}

/** 목록의 한 줄. 누르면 그 장소를 카드에 띄운다. 왼쪽 자리에 순위를 둔다 */
export function PlaceRow({ place, selected = false, rank, onOpen }: PlaceRowProps) {
  const sub = joinParts([
    place.bestWindow ? windowText(place.bestWindow) : patternText(place.pattern),
    travelText(place.travel),
    gradeShort(place.skyGrade),
  ])
  const note = place.notes[0]
  const score = average(windowHours(place.hours, place.bestWindow), (hour) => hour.score)

  return (
    <button
      type="button"
      className="row ranked"
      aria-current={selected ? "true" : undefined}
      onClick={() => onOpen(place)}
    >
      <RowSlot rank={rank} />
      <div>
        <div className="row-name">
          {place.name}
          {place.type === "BOOKMARK" ? (
            <span className="mine">
              <BookmarkIcon filled />북마크
            </span>
          ) : null}
          <PhotoMark spotId={place.spotId} />
        </div>
        <div className="row-sub">
          {sub}
          {note ? (
            <>
              {sub ? <span className="sep"> · </span> : null}
              <span className="note">{noteText(note, place)}</span>
            </>
          ) : null}
        </div>
      </div>
      <Rating level={place.level} compact />
    </button>
  )
}
