/**
 * 지도에서 명소를 하늘의 세 단계와 태그로 걸러 보기.
 *
 * 단계는 고른 것 가운데 하나에 들면 보이고, 태그도 고른 것 가운데 하나라도 있으면 보인다. 둘 다 고르면 두 조건을 모두
 * 만족해야 한다. 아무것도 고르지 않은 쪽은 거르지 않는다. 북마크는 내가 저장한 곳이라 거르지 않는다.
 * 고른 것은 이 브라우저에 남는다.
 */
import type { NightPlace, SkyGrade, SpotTag } from "./types"

export interface MapFilter {
  grades: SkyGrade[]
  tags: SpotTag[]
}

export const EMPTY_FILTER: MapFilter = { grades: [], tags: [] }

/** 어두운 쪽부터 */
export const SKY_GRADES: readonly SkyGrade[] = ["DARKEST", "DARKER", "OTHER"]

export const SPOT_TAGS: readonly SpotTag[] = ["DATE", "PHOTO", "NIGHT_VIEW", "CAMPING", "SEA", "EASY_ACCESS"]

/**
 * 단계의 이름. 국내 순위로 나눈 것이라 장소 카드의 "국내 상위 N%의 어두운 하늘이에요"와 같은 말로 부르고, 은하수가 보인다고는
 * 하지 않는다. 경계(20, 40)는 서버의 정책값이라 바뀌면 여기도 바꾼다(백엔드 저장소 docs/SCORING.md "광해").
 */
const GRADE_NAME: Record<SkyGrade, string> = {
  DARKEST: "국내 상위 20% 어두운 하늘",
  DARKER: "국내 상위 20~40% 어두운 하늘",
  OTHER: "그 밖의 곳",
}

/** 지도의 걸러 보기 버튼 */
const GRADE_CHIP: Record<SkyGrade, string> = {
  DARKEST: "국내 상위 20%",
  DARKER: "상위 20~40%",
  OTHER: "그 밖",
}

const TAG_NAME: Record<SpotTag, string> = {
  DATE: "데이트",
  PHOTO: "사진 명소",
  NIGHT_VIEW: "야경",
  CAMPING: "캠핑장",
  SEA: "바다",
  EASY_ACCESS: "수도권 근처",
}

export function gradeName(grade: SkyGrade): string {
  return GRADE_NAME[grade]
}

/**
 * 목록 줄의 국내 순위. 단계의 경계(20%, 40%)가 아니라 장소의 실제 순위를 적어서 장소 카드의 "국내 상위 N%의 어두운
 * 하늘이에요"와 같은 숫자가 나온다. 상위 40% 밖이거나 순위가 없으면 적을 것이 없어서 비운다
 */
export function rankShort(place: Pick<NightPlace, "skyGrade" | "skyRank">): string {
  if (place.skyGrade !== "DARKEST" && place.skyGrade !== "DARKER") return ""
  return place.skyRank === undefined ? "" : `어두운 하늘 상위 ${place.skyRank}%`
}

export function gradeChip(grade: SkyGrade): string {
  return GRADE_CHIP[grade]
}

export function tagName(tag: SpotTag): string {
  return TAG_NAME[tag]
}

/** 장소에 붙은 태그를 정해 둔 순서대로 이름으로 */
export function tagNames(tags: readonly SpotTag[] | undefined): string[] {
  if (!tags || tags.length === 0) return []
  return SPOT_TAGS.filter((tag) => tags.includes(tag)).map(tagName)
}

export function isFiltering(filter: MapFilter): boolean {
  return filter.grades.length > 0 || filter.tags.length > 0
}

export function matchesFilter(place: NightPlace, filter: MapFilter): boolean {
  if (place.type === "BOOKMARK") return true
  if (filter.grades.length > 0 && (!place.skyGrade || !filter.grades.includes(place.skyGrade))) return false
  if (filter.tags.length > 0 && !(place.tags ?? []).some((tag) => filter.tags.includes(tag))) return false
  return true
}

/** 지도에 그릴 장소. 지금 고른 장소는 걸러지더라도 남겨서 카드와 지도가 어긋나지 않게 한다 */
export function filterPlaces<T extends NightPlace>(
  places: readonly T[],
  filter: MapFilter,
  keep: (place: T) => boolean = () => false,
): T[] {
  if (!isFiltering(filter)) return [...places]
  return places.filter((place) => keep(place) || matchesFilter(place, filter))
}

export function toggle<T>(values: readonly T[], value: T): T[] {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value]
}

/**
 * 고를 수 있는 태그. 지금 장소들에 붙은 태그와 이미 고른 태그만 보여 준다. 태그를 주지 않는 서버면 비어 있어서
 * 태그 버튼이 나오지 않는다.
 */
export function availableTags(places: readonly NightPlace[], chosen: readonly SpotTag[]): SpotTag[] {
  return SPOT_TAGS.filter((tag) => chosen.includes(tag) || places.some((place) => place.tags?.includes(tag)))
}

const STORAGE_KEY = "bb.mapFilter"

/** 저장된 값을 믿지 않고 아는 값만 남긴다 */
export function parseFilter(raw: string | null): MapFilter {
  if (!raw) return EMPTY_FILTER
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== "object" || value === null) return EMPTY_FILTER
    const record = value as Record<string, unknown>
    const grades = Array.isArray(record.grades)
      ? SKY_GRADES.filter((grade) => (record.grades as unknown[]).includes(grade))
      : []
    const tags = Array.isArray(record.tags) ? SPOT_TAGS.filter((tag) => (record.tags as unknown[]).includes(tag)) : []
    return { grades, tags }
  } catch {
    return EMPTY_FILTER
  }
}

export function loadFilter(): MapFilter {
  try {
    return parseFilter(window.localStorage.getItem(STORAGE_KEY))
  } catch {
    return EMPTY_FILTER
  }
}

export function saveFilter(filter: MapFilter): void {
  try {
    if (isFiltering(filter)) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(filter))
    else window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // 저장하지 못해도 이번에 고른 것은 화면에 그대로 남는다
  }
}
