import { average, windowHours } from "@/lib/tonight/hours"
import { joinParts, travelText } from "@/lib/tonight/place"
import { windowText } from "@/lib/tonight/time"
import type { NightHour, NightPlace } from "@/lib/tonight/types"
import { usePhotoSummary } from "@/lib/tonight/use-photo-summary"
import { noteText, patternText } from "@/lib/tonight/wording"
import { BookmarkIcon } from "./icons"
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
 * 명소에 다녀온 사람이 올린 최근 사진 한 장. 목록 줄 왼쪽에 작은 정사각형으로 둔다. 사진이 없거나 아직 받지 못했으면 null.
 * 순위가 있는 줄은 사진 구석에 순위를 적는다
 */
export function SpotThumb({ spotId, rank }: { spotId: number | undefined; rank?: number }) {
  const summary = usePhotoSummary(spotId)
  const photo = summary?.latest[0]
  if (!photo) return null
  return (
    <span className="row-thumb">
      <img src={photo.thumbUrl} alt="" loading="lazy" />
      {rank === undefined ? null : <span aria-label={`${rank}번째`}>{rank}</span>}
    </span>
  )
}

/** 목록의 한 줄. 누르면 그 장소를 카드에 띄운다. 명소에 올라온 사진이 있으면 순위 번호 대신 그 사진을 둔다 */
export function PlaceRow({ place, selected = false, rank, onOpen }: PlaceRowProps) {
  const thumb = usePhotoSummary(place.spotId)?.latest[0]
  const sub = joinParts([place.bestWindow ? windowText(place.bestWindow) : patternText(place.pattern), travelText(place.travel)])
  const note = place.notes[0]
  const score = average(windowHours(place.hours, place.bestWindow), (hour) => hour.score)

  return (
    <button
      type="button"
      className={[rank === undefined ? "row" : "row ranked", thumb ? "with-thumb" : ""].filter(Boolean).join(" ")}
      aria-current={selected ? "true" : undefined}
      onClick={() => onOpen(place)}
    >
      {thumb ? (
        <SpotThumb spotId={place.spotId} rank={rank} />
      ) : rank === undefined ? null : (
        <span className="row-rank" aria-label={`${rank}번째`}>
          {rank}
        </span>
      )}
      <div>
        <div className="row-name">
          {place.name}
          {place.type === "BOOKMARK" ? (
            <span className="mine">
              <BookmarkIcon filled />북마크
            </span>
          ) : null}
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
