import { describe, expect, it } from "vitest"
import { makePlace, recordedNight } from "./__fixtures__"
import { rankHint, rankOf } from "./rank-hint"

describe("rankOf", () => {
  it("후보 목록의 줄 번호와 같은 순서로 센다", () => {
    const night = recordedNight()
    expect(night.places.map((place) => rankOf(night, place))).toEqual([1, 2, 3, 4])
  })

  it("가볼 만한 곳이 없는 밤에는 쉬어가라는 곳을 빼고 센다", () => {
    const recorded = recordedNight()
    // 남는 것은 아쉬운 곳 하나와 어려운 곳 하나다. 목록에는 아쉬운 곳만 나온다
    const night = { ...recorded, places: recorded.places.slice(2) }
    expect(night.places.map((place) => place.level)).toEqual(["MAYBE", "NO"])
    expect(rankOf(night, night.places[0])).toBe(1)
    expect(rankOf(night, night.places[1])).toBeNull()
  })

  it("목록에 없는 곳은 순위가 없다", () => {
    expect(rankOf(recordedNight(), makePlace({ id: 987654, name: "목록 밖" }))).toBeNull()
  })
})

describe("rankHint", () => {
  it("1위는 가장 좋은 곳이라고 적는다", () => {
    expect(rankHint("오늘 밤", 1, "STRONG")).toBe("오늘 밤 별 보기 가장 좋은 곳")
    expect(rankHint("내일 밤", 1, "GOOD")).toBe("내일 밤 별 보기 가장 좋은 곳")
  })

  it("그 아래는 몇 번째로 좋은 곳인지 적는다", () => {
    expect(rankHint("오늘 밤", 3, "GOOD")).toBe("오늘 밤 별 보기 3번째로 좋은 곳")
  })

  it("별 보기 좋은 등급이 아니면 좋은 곳이라고 부르지 않는다", () => {
    expect(rankHint("토요일 밤", 1, "MAYBE")).toBe("토요일 밤 후보 가운데 1번째")
    expect(rankHint("오늘 밤", 5, "NO")).toBe("오늘 밤 후보 가운데 5번째")
  })
})
