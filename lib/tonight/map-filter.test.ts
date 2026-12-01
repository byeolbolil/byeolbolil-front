import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { makePlace } from "./__fixtures__"
import { unwrapNight } from "./api"
import { knownSky, knownTags } from "./clean"
import {
  availableTags,
  EMPTY_FILTER,
  filterPlaces,
  gradeChip,
  rankShort,
  loadFilter,
  matchesFilter,
  parseFilter,
  saveFilter,
  tagNames,
  toggle,
} from "./map-filter"

const darkest = makePlace({ id: 1, skyGrade: "DARKEST", tags: ["PHOTO", "CAMPING"] })
const darker = makePlace({ id: 2, skyGrade: "DARKER", tags: ["SEA"] })
const other = makePlace({ id: 3, skyGrade: "OTHER", tags: [] })
const unknown = makePlace({ id: 4, skyGrade: undefined, tags: undefined })
const bookmark = makePlace({ id: 5, type: "BOOKMARK", spotId: undefined, skyGrade: "OTHER" })
const all = [darkest, darker, other, unknown, bookmark]

describe("응답의 단계와 태그", () => {
  it("아는 단계만 받는다", () => {
    expect(knownSky({ skyGrade: "DARKER" })).toEqual({ skyGrade: "DARKER" })
    expect(knownSky({ skyGrade: "GALAXY" })).toEqual({})
    expect(knownSky({ skyGrade: 1 })).toEqual({})
  })

  it("태그는 아는 값만 겹치지 않게 남기고, 없거나 배열이 아니면 빈 배열이다", () => {
    expect(knownTags(["SEA", "DATE", "SEA", "UFO", 3])).toEqual(["SEA", "DATE"])
    expect(knownTags(undefined)).toEqual([])
    expect(knownTags("SEA")).toEqual([])
  })

  it("밤 추천 응답에서 단계와 태그를 꺼낸다. 태그가 없는 예전 서버의 장소는 빈 배열이다", () => {
    const body = {
      success: true,
      data: {
        date: "2026-11-30",
        criteria: {},
        places: [
          { name: "가", skyGrade: "DARKEST", tags: ["PHOTO"], notes: [] },
          { name: "나", notes: [] },
        ],
      },
    }
    const [first, second] = unwrapNight(body).places
    expect(first.skyGrade).toBe("DARKEST")
    expect(first.tags).toEqual(["PHOTO"])
    expect("skyGrade" in second).toBe(false)
    expect(second.tags).toEqual([])
  })
})

describe("걸러 보기", () => {
  it("아무것도 고르지 않으면 모두 보인다", () => {
    expect(filterPlaces(all, EMPTY_FILTER)).toEqual(all)
  })

  it("단계는 고른 것 가운데 하나에 들면 보이고, 단계를 모르는 명소는 빠진다", () => {
    const shown = filterPlaces(all, { grades: ["DARKEST", "DARKER"], tags: [] })
    expect(shown.map((place) => place.id)).toEqual([1, 2, 5])
  })

  it("태그는 고른 것 가운데 하나라도 있으면 보인다", () => {
    const shown = filterPlaces(all, { grades: [], tags: ["CAMPING", "SEA"] })
    expect(shown.map((place) => place.id)).toEqual([1, 2, 5])
  })

  it("단계와 태그를 함께 고르면 둘 다 맞아야 한다", () => {
    expect(matchesFilter(darkest, { grades: ["DARKEST"], tags: ["SEA"] })).toBe(false)
    expect(matchesFilter(darker, { grades: ["DARKER"], tags: ["SEA"] })).toBe(true)
  })

  it("북마크는 거르지 않는다", () => {
    expect(matchesFilter(bookmark, { grades: ["DARKEST"], tags: ["DATE"] })).toBe(true)
  })

  it("고른 장소는 걸러지더라도 남긴다", () => {
    const shown = filterPlaces(all, { grades: ["DARKEST"], tags: [] }, (place) => place.id === 3)
    expect(shown.map((place) => place.id)).toEqual([1, 3, 5])
  })

  it("태그 버튼은 장소에 붙은 태그와 이미 고른 태그만 정해 둔 순서로 나온다", () => {
    expect(availableTags(all, [])).toEqual(["PHOTO", "CAMPING", "SEA"])
    expect(availableTags(all, ["DATE"])).toEqual(["DATE", "PHOTO", "CAMPING", "SEA"])
    expect(availableTags([unknown], [])).toEqual([])
  })

  it("한 번 더 누르면 빠진다", () => {
    expect(toggle(["SEA"], "DATE")).toEqual(["SEA", "DATE"])
    expect(toggle(["SEA", "DATE"], "SEA")).toEqual(["DATE"])
  })
})

describe("이름", () => {
  it("목록 줄은 단계의 경계가 아니라 장소의 실제 순위를 적는다", () => {
    expect(rankShort({ skyGrade: "DARKEST", skyRank: 7 })).toBe("어두운 하늘 상위 7%")
    expect(rankShort({ skyGrade: "DARKER", skyRank: 29 })).toBe("어두운 하늘 상위 29%")
    expect(rankShort({ skyGrade: "OTHER", skyRank: 55 })).toBe("")
    expect(rankShort({ skyGrade: "DARKER", skyRank: undefined })).toBe("")
    expect(rankShort({ skyGrade: undefined, skyRank: 12 })).toBe("")
  })

  it("단계의 걸러 보기 이름과 태그 이름", () => {
    expect(gradeChip("DARKER")).toBe("상위 20~40%")
    expect(tagNames(["SEA", "EASY_ACCESS"])).toEqual(["바다", "수도권 근처"])
    expect(tagNames(["SEA", "DATE"])).toEqual(["데이트", "바다"])
    expect(tagNames(undefined)).toEqual([])
  })
})

describe("저장", () => {
  // 단위 테스트는 node에서 돌아서 브라우저 저장소를 흉내 낸다
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
        removeItem: (key: string) => store.delete(key),
      },
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it("저장된 값은 아는 것만 남기고, 깨진 값은 비운다", () => {
    expect(parseFilter('{"grades":["DARKER","MILKY_WAY"],"tags":["SEA",1]}')).toEqual({ grades: ["DARKER"], tags: ["SEA"] })
    expect(parseFilter("{")).toEqual(EMPTY_FILTER)
    expect(parseFilter("null")).toEqual(EMPTY_FILTER)
    expect(parseFilter(null)).toEqual(EMPTY_FILTER)
  })

  it("고른 것을 남기고 다시 읽는다. 모두 풀면 지운다", () => {
    saveFilter({ grades: ["OTHER"], tags: ["DATE"] })
    expect(loadFilter()).toEqual({ grades: ["OTHER"], tags: ["DATE"] })
    saveFilter(EMPTY_FILTER)
    expect(window.localStorage.getItem("bb.mapFilter")).toBeNull()
  })

  it("저장소를 쓸 수 없으면 아무것도 고르지 않은 것으로 본다", () => {
    vi.stubGlobal("window", {})
    expect(loadFilter()).toEqual(EMPTY_FILTER)
    expect(() => saveFilter({ grades: ["DARKER"], tags: [] })).not.toThrow()
  })
})
