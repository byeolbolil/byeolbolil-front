import { describe, expect, it } from "vitest"
import type { FoundPlace } from "./geocode"
import { addRecent, choiceKey, MAX_RECENT, parseRecent, removeRecent, type SearchChoice } from "./recent-places"

const place = (name: string, lat = 35.7931, lon = 127.3794, provider: FoundPlace["provider"] = "OSM"): SearchChoice => ({
  kind: "place",
  place: { name, address: "전북특별자치도 진안군", lat, lon, provider },
})
const point = (lat: number, lon: number): SearchChoice => ({ kind: "point", lat, lon })

describe("addRecent", () => {
  it("고른 것을 맨 앞에 둔다", () => {
    const list = addRecent(addRecent([], place("덕유산")), place("천문대"))
    expect(list.map((item) => (item.kind === "place" ? item.place.name : ""))).toEqual(["천문대", "덕유산"])
  })

  it("같은 곳을 다시 고르면 예전 기록을 빼고 맨 앞으로 올린다", () => {
    let list = [place("덕유산"), place("천문대"), point(36, 128)]
    list = addRecent(list, place("천문대"))
    expect(list.map(choiceKey)).toEqual([place("천문대"), place("덕유산"), point(36, 128)].map(choiceKey))
    list = addRecent(list, point(36.00001, 128.00001))
    expect(list).toHaveLength(3)
    expect(list[0]).toEqual(point(36.00001, 128.00001))
  })

  it("이름이 같아도 좌표가 다르면 다른 곳이다", () => {
    const list = addRecent([place("화악산", 37.99, 127.5)], place("화악산", 35.59, 128.69))
    expect(list).toHaveLength(2)
  })

  it(`${MAX_RECENT}개까지만 남긴다`, () => {
    let list: SearchChoice[] = []
    for (let index = 0; index < MAX_RECENT + 3; index += 1) list = addRecent(list, point(35 + index / 10, 127))
    expect(list).toHaveLength(MAX_RECENT)
    expect(list[0]).toEqual(point(35 + (MAX_RECENT + 2) / 10, 127))
  })
})

describe("removeRecent", () => {
  it("그 곳만 뺀다", () => {
    const list = removeRecent([place("덕유산"), place("천문대")], place("덕유산"))
    expect(list.map(choiceKey)).toEqual([choiceKey(place("천문대"))])
  })
})

describe("parseRecent", () => {
  it("저장한 모양을 그대로 읽는다", () => {
    const list = [place("덕유산", 35.86, 127.75, "KAKAO"), point(35.79, 127.37)]
    expect(parseRecent(JSON.stringify(list))).toEqual(list)
  })

  it("비었거나 깨졌거나 모양이 다르면 그 항목을 버린다", () => {
    expect(parseRecent(null)).toEqual([])
    expect(parseRecent("")).toEqual([])
    expect(parseRecent("{")).toEqual([])
    expect(parseRecent(JSON.stringify({ kind: "point", lat: 1, lon: 2 }))).toEqual([])
    const raw = JSON.stringify([
      null,
      "덕유산",
      { kind: "point", lat: "35", lon: 127 },
      { kind: "point", lat: 95, lon: 127 },
      { kind: "place", place: { name: "", lat: 35, lon: 127 } },
      { kind: "place", place: { name: "덕유산", lat: 35, lon: null } },
      { kind: "other", lat: 35, lon: 127 },
      { kind: "place", place: { name: "천문대", lat: 35, lon: 127, provider: "?" } },
    ])
    expect(parseRecent(raw)).toEqual([{ kind: "place", place: { name: "천문대", address: "", lat: 35, lon: 127, provider: "OSM" } }])
  })

  it("겹치거나 너무 많은 기록은 앞의 것을 남기고 정리한다", () => {
    const many = Array.from({ length: MAX_RECENT + 4 }, (_, index) => point(35 + index / 10, 127))
    const raw = JSON.stringify([point(36, 128), ...many.slice(0, 2), point(36, 128), ...many.slice(2)])
    const list = parseRecent(raw)
    expect(list).toHaveLength(MAX_RECENT)
    expect(list[0]).toEqual(point(36, 128))
    expect(list.filter((item) => choiceKey(item) === choiceKey(point(36, 128)))).toHaveLength(1)
  })
})
