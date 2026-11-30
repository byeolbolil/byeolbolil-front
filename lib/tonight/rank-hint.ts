import { buildNightView } from "./facts"
import { placeKey } from "./place"
import type { NightPlace, NightRecommendation } from "./types"
import { isWorthGoing } from "./wording"

/**
 * 이 장소가 그 밤의 후보 가운데 몇 번째인지. 후보 목록의 줄 번호와 같은 순서로 센다(가볼 만한 곳이 없는 밤에는 쉬어가라는 곳을 뺀다).
 * 목록에 없는 곳(이동 시간 한도 밖의 북마크, 주소로 연 자리)은 null이다
 */
export function rankOf(recommendation: NightRecommendation, place: NightPlace): number | null {
  const view = buildNightView(recommendation)
  const list = view.top ? recommendation.places : view.rest
  const key = placeKey(place)
  const index = list.findIndex((item) => placeKey(item) === key)
  return index < 0 ? null : index + 1
}

/**
 * 장소 화면 맨 위에 적는 한 줄. 첫 화면에 이 장소가 왜 떠 있는지를 알린다.
 * 별 보기 좋은 등급이 아닌 곳은 "좋은 곳"이라고 부르지 않고 후보 가운데 몇 번째인지만 적는다
 */
export function rankHint(nightName: string, rank: number, level: NightPlace["level"]): string {
  if (!isWorthGoing(level)) return `${nightName} 후보 가운데 ${rank}번째`
  if (rank === 1) return `${nightName} 별 보기 가장 좋은 곳`
  return `${nightName} 별 보기 ${rank}번째로 좋은 곳`
}
