import { useEffect, useRef } from "react"
import { buildNightView } from "@/lib/tonight/facts"
import { placeKey } from "@/lib/tonight/place"
import type { NightPlace, NightRecommendation } from "@/lib/tonight/types"
import { Rating } from "./rating"

interface CandidateStripProps {
  /** 후보 목록의 밤 */
  night: NightRecommendation
  /** 장소 화면에 떠 있는 장소의 키 */
  shownKey: string | null
  /** 장소 화면이 보여 주는 밤이 후보 목록의 밤과 다르면 그 밤의 이름. 같으면 null */
  otherNight: string | null
  onOpenPlace: (place: NightPlace) => void
  /** 장소 화면에서 고른 밤으로 후보 목록의 밤을 맞춘다 */
  onFollowNight: () => void
  /** 아래의 전체 후보 목록으로 내려간다 */
  onShowAll: () => void
}

/**
 * 좁은 화면의 장소 화면 맨 위에 두는 그 밤 후보의 한 줄. 목록이 장소 화면 아래(첫 화면에서 두 화면쯤 내려간 곳)에
 * 있어서, 첫 화면에서 다른 곳도 있다는 것과 그리로 가는 길을 모양으로 보여 준다. 번호는 목록의 번호와 같고,
 * 누르면 목록의 줄을 누른 것과 같다. 장소 화면에서 다른 밤을 골랐으면 그 밤의 후보는 아직 모르므로, 목록의 밤을
 * 그 밤으로 맞추는 버튼 하나만 둔다. 밤이 다른 후보를 보여 주면 장소 화면과 목록이 다른 밤을 말하게 된다.
 */
export function CandidateStrip({ night, shownKey, otherNight, onOpenPlace, onFollowNight, onShowAll }: CandidateStripProps) {
  const listRef = useRef<HTMLDivElement>(null)
  const view = buildNightView(night)
  const list = view.top ? night.places : view.rest

  // 떠 있는 장소의 칸이 줄 밖에 있으면 옆으로만 옮긴다. scrollIntoView는 페이지까지 움직여서 쓰지 않는다
  useEffect(() => {
    const strip = listRef.current
    const current = strip?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!strip || !current) return
    const left = current.offsetLeft - strip.offsetLeft
    if (left < strip.scrollLeft || left + current.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = left
  }, [shownKey, night])

  if (otherNight !== null) {
    return (
      <div className="cand-strip">
        <button type="button" className="cand cand-follow" onClick={onFollowNight}>
          {otherNight} 후보 보기
        </button>
      </div>
    )
  }
  if (list.length < 2) return null
  return (
    <div className="cand-strip" ref={listRef} role="group" aria-label="그날 밤 후보">
      {list.map((place, index) => (
        <button
          key={placeKey(place)}
          type="button"
          className="cand"
          aria-current={placeKey(place) === shownKey ? "true" : undefined}
          onClick={() => onOpenPlace(place)}
        >
          <span className="cand-rank">{index + 1}</span>
          <span className="cand-name">{place.name}</span>
          <Rating level={place.level} compact />
        </button>
      ))}
      <button type="button" className="cand cand-all" onClick={onShowAll}>
        {list.length}곳 모두 보기
      </button>
    </div>
  )
}
