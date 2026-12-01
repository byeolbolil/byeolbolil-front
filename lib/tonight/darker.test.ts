import { describe, expect, it } from "vitest"
import { darkerDistanceText, darkerName, darkerSiteText, darkerUrl, roadviewUrl, routeUrl, unwrapDarker } from "./darker"

const place = {
  latitude: 37.652686,
  longitude: 126.962809,
  distanceKm: 9.7,
  travelMinutes: 13,
  withinKm: 10,
  skyBrightness: 43.37,
  skyClass: "SUBURBAN",
  skyRank: 98,
  parking: true,
  viewpoint: false,
  smallRoad: true,
}

describe("더 어두운 가까운 곳", () => {
  it("좌표를 소수 다섯째 자리까지 보낸다", () => {
    expect(darkerUrl({ lat: 37.5665, lon: 126.978 })).toBe("/api/v1/recommendations/darker?lat=37.56650&lon=126.97800&radiusKm=100")
    expect(darkerUrl({ lat: 37.5665, lon: 126.978 }, 30)).toBe("/api/v1/recommendations/darker?lat=37.56650&lon=126.97800&radiusKm=30")
  })

  it("찾은 곳을 순서대로 받는다", () => {
    const body = { success: true, data: { latitude: 37.5665, longitude: 126.978, places: [place, { ...place, withinKm: 25, distanceKm: 23.6 }] } }

    expect(unwrapDarker(body)).toEqual([
      { lat: 37.652686, lon: 126.962809, distanceKm: 9.7, travelMinutes: 13, withinKm: 10, skyBrightness: 43.37, skyClass: "SUBURBAN", skyRank: 98, parking: true, viewpoint: false, smallRoad: true },
      expect.objectContaining({ withinKm: 25, distanceKm: 23.6 }),
    ])
  })

  it("찾은 곳이 없으면 빈 목록이다", () => {
    expect(unwrapDarker({ success: true, data: { places: [] } })).toEqual([])
  })

  it("좌표나 거리가 없는 항목은 버린다", () => {
    const body = { success: true, data: { places: [{ ...place, latitude: undefined }, { ...place, distanceKm: "9.7" }, place] } }

    expect(unwrapDarker(body)).toHaveLength(1)
  })

  it("모르는 등급은 버리고 자리 표시가 없으면 없는 것으로 본다", () => {
    const body = { success: true, data: { places: [{ latitude: 37, longitude: 127, distanceKm: 5, travelMinutes: 7, withinKm: 10, skyClass: "BORTLE_4" }] } }

    expect(unwrapDarker(body)).toEqual([{ lat: 37, lon: 127, distanceKm: 5, travelMinutes: 7, withinKm: 10, parking: false, viewpoint: false, smallRoad: false }])
  })

  it("봉투가 아니거나 목록이 없으면 받지 않는다", () => {
    expect(() => unwrapDarker({ data: { places: [] } })).toThrow()
    expect(() => unwrapDarker({ success: true, data: {} })).toThrow()
  })
})

describe("찾은 곳을 적는 말", () => {
  it("이동 시간은 10분 단위, 거리는 10km부터 소수를 뗀다", () => {
    expect(darkerDistanceText({ distanceKm: 9.7, travelMinutes: 13 })).toBe("차로 약 10분 · 9.7km")
    expect(darkerDistanceText({ distanceKm: 95.7, travelMinutes: 124 })).toBe("차로 약 2시간 · 96km")
  })

  it("주차장이나 전망대가 있으면 그것을, 없으면 길가라고 적는다", () => {
    expect(darkerSiteText({ parking: true, viewpoint: false, smallRoad: true })).toBe("주차장 있음")
    expect(darkerSiteText({ parking: true, viewpoint: true, smallRoad: true })).toBe("주차장 · 전망대 있음")
    expect(darkerSiteText({ parking: false, viewpoint: false, smallRoad: true })).toBe("길가")
    expect(darkerSiteText({ parking: false, viewpoint: false, smallRoad: false })).toBe("큰길가")
  })

  it("이름은 거리와 자리로 부른다", () => {
    expect(darkerName({ distanceKm: 23.6, parking: true, viewpoint: false })).toBe("24km 거리의 주차장")
    expect(darkerName({ distanceKm: 8.9, parking: false, viewpoint: false })).toBe("9km 거리의 길가")
  })
})

describe("카카오맵 링크", () => {
  it("로드뷰는 위도, 경도 순서로 연다", () => {
    expect(roadviewUrl({ lat: 37.652686, lon: 126.962809 })).toBe("https://map.kakao.com/link/roadview/37.652686,126.962809")
  })

  it("좌표는 소수 여섯째 자리까지만 적는다", () => {
    expect(roadviewUrl({ lat: 36.84962727033745, lon: 129.26177631413697 })).toBe("https://map.kakao.com/link/roadview/36.849627,129.261776")
  })

  it("길찾기는 이름을 주소에 맞게 바꿔 넣는다", () => {
    expect(routeUrl("10km 거리의 길가", { lat: 37.6, lon: 127.1 })).toBe(
      `https://map.kakao.com/link/to/${encodeURIComponent("10km 거리의 길가")},37.6,127.1`,
    )
  })
})
