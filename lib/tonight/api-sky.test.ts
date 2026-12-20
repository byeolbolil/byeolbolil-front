import { describe, expect, it } from "vitest"
import { skyUrl, unwrapSky } from "./api"

describe("한 좌표의 하늘 밝기", () => {
  it("좌표를 소수 다섯째 자리까지 보낸다", () => {
    expect(skyUrl({ lat: 37.626334567, lon: 128.7394 })).toBe("/api/v1/recommendations/sky?lat=37.62633&lon=128.73940")
  })

  it("값이 있으면 그대로 받는다", () => {
    const body = {
      success: true,
      data: { latitude: 37.6, longitude: 128.7, skyBrightness: 3.11, skyClass: "RURAL", litSurroundings: false },
    }
    expect(unwrapSky(body)).toEqual({ skyBrightness: 3.11, skyClass: "RURAL", litSurroundings: false })
  })

  it("범위 밖이라 값이 빠지면 빈 값으로 받는다", () => {
    expect(unwrapSky({ success: true, data: { latitude: 35, longitude: 140 } })).toEqual({})
  })

  it("한국 밖이면 밤 평가를 볼 수 없는 곳이라고 받는다", () => {
    const body = { success: true, data: { latitude: 35.68, longitude: 139.76, skyBrightness: 72.8, skyClass: "URBAN", litSurroundings: true, supported: false } }
    expect(unwrapSky(body)).toEqual({ skyBrightness: 72.8, skyClass: "URBAN", litSurroundings: true, supported: false })
  })

  it("한국 밖의 순위는 어느 나라 안에서의 순위인지와 함께 받는다", () => {
    const body = { success: true, data: { skyBrightness: 0.4, skyClass: "DARK", skyRank: 12, skyRankCountry: "일본", supported: false } }
    expect(unwrapSky(body)).toEqual({ skyBrightness: 0.4, skyClass: "DARK", skyRank: 12, skyRankCountry: "일본", supported: false })
    expect(unwrapSky({ success: true, data: { skyBrightness: 0.4, skyRankCountry: "일본" } })).toEqual({ skyBrightness: 0.4 })
  })

  it("모르는 등급은 버린다", () => {
    expect(unwrapSky({ success: true, data: { skyBrightness: 3, skyClass: "BORTLE_4" } })).toEqual({ skyBrightness: 3 })
  })

  it("먼 불빛이 보이는 정도를 받고, 모르는 값이나 없는 값은 버린다", () => {
    for (const view of ["DIRECT", "PARTIAL", "NONE"]) {
      const body = { success: true, data: { skyBrightness: 1, lightsInView: { median: 0.74, max: 4.69, view } } }
      expect(unwrapSky(body).lightsInView).toEqual({ view, median: 0.74, max: 4.69 })
    }
    expect(unwrapSky({ success: true, data: { skyBrightness: 1 } })).toEqual({ skyBrightness: 1 })
    expect(unwrapSky({ success: true, data: { skyBrightness: 1, lightsInView: { view: "FAR" } } })).toEqual({ skyBrightness: 1 })
    expect(unwrapSky({ success: true, data: { skyBrightness: 1, lightsInView: "DIRECT" } })).toEqual({ skyBrightness: 1 })
  })

  it("봉투가 아니면 받지 않는다", () => {
    expect(() => unwrapSky({ data: {} })).toThrow()
  })
})
