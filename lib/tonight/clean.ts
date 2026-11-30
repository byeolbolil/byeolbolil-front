/**
 * 서버가 값 목록을 늘려도 화면이 버티게, 응답에서 모르는 값을 걸러 낸다.
 * API 문서가 주의 사항과 등급의 값은 늘어날 수 있다고 적어 두었다(백엔드 저장소 docs/API.md).
 */
import type { NightNote, SkyClass, SkyGrade, SpotTag } from "./types"

const NOTES: readonly string[] = ["CLEARS_LATE", "BRIGHT_MOON", "CITY_LIGHTS", "LIGHTS_IN_VIEW", "DEW"] satisfies NightNote[]
const SKY_CLASSES: readonly string[] = ["NATURAL", "DARK", "RURAL", "SUBURBAN", "URBAN"] satisfies SkyClass[]
const SKY_GRADES: readonly string[] = ["MILKY_WAY_CLEAR", "MILKY_WAY", "BRIGHT_STARS"] satisfies SkyGrade[]
const TAGS: readonly string[] = ["DATE", "PHOTO", "NIGHT_VIEW", "CAMPING", "SEA", "EASY_ACCESS"] satisfies SpotTag[]

/** 아는 태그만 겹치지 않게 남긴다. 배열이 아니면(이 값을 주기 전의 서버) 빈 배열이다 */
export function knownTags(value: unknown): SpotTag[] {
  if (!Array.isArray(value)) return []
  const tags = value.filter((tag): tag is SpotTag => typeof tag === "string" && TAGS.includes(tag))
  return [...new Set(tags)]
}

/** 아는 주의 사항만 남긴다. 배열이 아니면 빈 배열이다 */
export function knownNotes(value: unknown): NightNote[] {
  if (!Array.isArray(value)) return []
  return value.filter((note): note is NightNote => typeof note === "string" && NOTES.includes(note))
}

export interface KnownSky {
  skyBrightness?: number
  skyClass?: SkyClass
  skyRank?: number
  skyGrade?: SkyGrade
}

/** 하늘 밝기와 등급, 국내 순위, 세 단계. 숫자가 아니거나 모르는 등급, 범위 밖의 순위면 없는 것으로 본다 */
export function knownSky(item: Record<string, unknown>): KnownSky {
  const sky: KnownSky = {}
  if (typeof item.skyBrightness === "number" && Number.isFinite(item.skyBrightness)) {
    sky.skyBrightness = item.skyBrightness
  }
  if (typeof item.skyClass === "string" && SKY_CLASSES.includes(item.skyClass)) {
    sky.skyClass = item.skyClass as SkyClass
  }
  if (typeof item.skyRank === "number" && Number.isInteger(item.skyRank) && item.skyRank >= 1 && item.skyRank <= 100) {
    sky.skyRank = item.skyRank
  }
  if (typeof item.skyGrade === "string" && SKY_GRADES.includes(item.skyGrade)) {
    sky.skyGrade = item.skyGrade as SkyGrade
  }
  return sky
}
