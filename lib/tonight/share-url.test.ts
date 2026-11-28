import { describe, expect, it } from "vitest"
import { coordsEntry, coordsPath, entryNight, parseCoords, parseDate, parseSpotId, sharePath, spotEntry, spotPath } from "./share-url"

describe("명소 주소", () => {
  it("날짜가 없으면 오늘 밤이다", () => {
    expect(spotEntry("13")).toEqual({ kind: "spot", spotId: 13, date: null })
  })

  it("날짜가 있으면 그 밤이다", () => {
    expect(spotEntry("13", "2026-11-29")).toEqual({ kind: "spot", spotId: 13, date: "2026-11-29" })
  })

  it("명소 ID가 숫자가 아니거나 0이면 주소를 읽지 않는다", () => {
    expect(spotEntry("abc")).toBeNull()
    expect(spotEntry("0")).toBeNull()
    expect(spotEntry("-3")).toBeNull()
    expect(spotEntry("013")).toBeNull()
    expect(parseSpotId("99999999999")).toBeNull()
  })

  it("깨진 날짜는 버리고 오늘 밤으로 연다", () => {
    expect(spotEntry("13", "2026-02-30")).toEqual({ kind: "spot", spotId: 13, date: null })
    expect(spotEntry("13", "tomorrow")).toEqual({ kind: "spot", spotId: 13, date: null })
    expect(parseDate("2026-1-5")).toBeNull()
    expect(parseDate("2028-02-29")).toBe("2028-02-29")
  })

  it("날짜가 있으면 경로 끝에 붙인다", () => {
    expect(spotPath(13, null)).toBe("/s/13")
    expect(spotPath(13, "2026-11-29")).toBe("/s/13/2026-11-29")
  })
})

describe("좌표 주소", () => {
  it("위도와 경도를 쉼표로 읽는다", () => {
    expect(coordsEntry("37.6263,128.7394")).toEqual({ kind: "at", lat: 37.6263, lon: 128.7394, date: null })
    expect(coordsEntry("37.6263%2C128.7394", "2026-11-29")).toEqual({ kind: "at", lat: 37.6263, lon: 128.7394, date: "2026-11-29" })
  })

  it("넷째 자리 너머는 반올림한다", () => {
    expect(parseCoords("37.626349,128.739451")).toEqual({ lat: 37.6263, lon: 128.7395 })
  })

  it("깨진 좌표는 읽지 않는다", () => {
    expect(parseCoords("37.6263")).toBeNull()
    expect(parseCoords("37.6263,")).toBeNull()
    expect(parseCoords("abc,def")).toBeNull()
    expect(parseCoords("95,128")).toBeNull()
    expect(parseCoords("37,190")).toBeNull()
    expect(parseCoords("37.6,128.7,5")).toBeNull()
    expect(parseCoords("%E0%A4%A")).toBeNull()
  })

  it("좌표는 넷째 자리까지, 끝의 0은 떼고 적는다", () => {
    expect(coordsPath({ lat: 37.626349, lon: 128.5 }, null)).toBe("/at/37.6263,128.5")
    expect(coordsPath({ lat: 37.6263, lon: 128.7394 }, "2026-11-29")).toBe("/at/37.6263,128.7394/2026-11-29")
  })

  it("적은 주소를 다시 읽으면 같은 자리다", () => {
    const path = coordsPath({ lat: 36.43358, lon: 126.35595 }, "2026-11-29")
    const [, , coords, date] = path.split("/")
    expect(coordsEntry(coords, date)).toEqual({ kind: "at", lat: 36.4336, lon: 126.356, date: "2026-11-29" })
  })
})

describe("공유하는 주소", () => {
  it("명소이거나 명소를 저장한 북마크면 명소 주소다", () => {
    expect(sharePath({ spotId: 1, latitude: 37.62633, longitude: 128.73942 }, "2026-11-29")).toBe("/s/1/2026-11-29")
  })

  it("직접 고른 자리는 좌표 주소다", () => {
    expect(sharePath({ latitude: 37.55, longitude: 126.91 }, "2026-11-29")).toBe("/at/37.55,126.91/2026-11-29")
  })
})

describe("처음 열 밤", () => {
  const nights = [{ date: "2026-11-28" }, { date: "2026-11-29" }, { date: "2026-11-30" }]

  it("예보가 닿는 밤이면 그 밤이다", () => {
    expect(entryNight("2026-11-29", nights)).toBe("2026-11-29")
  })

  it("지난 밤이면 오늘 밤(null)이다", () => {
    expect(entryNight("2026-11-20", nights)).toBeNull()
  })

  it("예보가 닿지 않는 밤이나 겨울 통제로 빠진 밤이면 오늘 밤이다", () => {
    expect(entryNight("2026-12-10", nights)).toBeNull()
    expect(entryNight("2026-11-29", [{ date: "2026-11-28" }])).toBeNull()
  })

  it("날짜가 없으면 오늘 밤이다", () => {
    expect(entryNight(null, nights)).toBeNull()
  })
})
