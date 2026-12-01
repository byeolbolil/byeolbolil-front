import { describe, expect, it } from "vitest"
import { bellOn, placeAlertsOf, withPlaceAlert } from "./place-alerts"

describe("placeAlertsOf", () => {
  it("북마크 응답의 alertEnabled를 옮긴다", () => {
    expect(
      placeAlertsOf([
        { bookmarkId: 1, name: "안반데기", alertEnabled: true },
        { bookmarkId: 2, name: "옥상", alertEnabled: false },
      ]),
    ).toEqual([
      { id: 1, name: "안반데기", enabled: true },
      { id: 2, name: "옥상", enabled: false },
    ])
  })

  it("alertEnabled가 없으면(예전 서버) 켜진 것으로 본다", () => {
    expect(placeAlertsOf([{ bookmarkId: 3, name: "별마로" }])).toEqual([{ id: 3, name: "별마로", enabled: true }])
  })

  it("이름이 비면 북마크한 곳으로 부르고, ID가 없는 항목과 배열이 아닌 응답은 버린다", () => {
    expect(placeAlertsOf([{ bookmarkId: 4, name: " " }, { name: "ID 없음" }])).toEqual([
      { id: 4, name: "북마크한 곳", enabled: true },
    ])
    expect(placeAlertsOf(null)).toEqual([])
    expect(placeAlertsOf({ bookmarkId: 1 })).toEqual([])
  })
})

describe("bellOn", () => {
  const alerts = [
    { id: 1, name: "안반데기", enabled: true },
    { id: 2, name: "옥상", enabled: false },
  ]

  it("계정 알림이 꺼져 있으면 장소 값과 상관없이 꺼져 보인다", () => {
    expect(bellOn(false, alerts, 1)).toBe(false)
  })

  it("계정 알림이 켜져 있으면 장소의 값을 따른다", () => {
    expect(bellOn(true, alerts, 1)).toBe(true)
    expect(bellOn(true, alerts, 2)).toBe(false)
  })

  it("목록에 아직 없는 북마크(막 저장한 곳)는 켜진 것으로 본다", () => {
    expect(bellOn(true, alerts, 9)).toBe(true)
  })
})

describe("withPlaceAlert", () => {
  it("한 곳의 값만 바꾸고 나머지는 그대로 둔다", () => {
    const before = [
      { id: 1, name: "안반데기", enabled: true },
      { id: 2, name: "옥상", enabled: true },
    ]
    expect(withPlaceAlert(before, 2, false)).toEqual([
      { id: 1, name: "안반데기", enabled: true },
      { id: 2, name: "옥상", enabled: false },
    ])
    expect(before[1].enabled).toBe(true)
  })
})
