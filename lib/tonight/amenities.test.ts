import { describe, expect, it } from "vitest"
import { amenityLines, checkedOnText, safeAmenities } from "./amenities"

describe("safeAmenities", () => {
  it("아는 값만 남기고 확인한 날을 함께 받는다", () => {
    expect(
      safeAmenities({ restroom: "LOCKED_AT_NIGHT", parking: " 40면쯤, 무료 ", overnight: "NO_CAMPING_COOKING", checkedOn: "2026-11-25" }),
    ).toEqual({ restroom: "LOCKED_AT_NIGHT", parking: "40면쯤, 무료", overnight: "NO_CAMPING_COOKING", checkedOn: "2026-11-25" })
  })

  it("확인하지 못한 항목은 키가 없다", () => {
    expect(safeAmenities({ overnight: "NO_CAMPING_COOKING", checkedOn: "2026-11-29" })).toEqual({
      overnight: "NO_CAMPING_COOKING",
      checkedOn: "2026-11-29",
    })
  })

  it("모르는 값과 빈 글은 버리고, 남은 것이 없으면 값이 없다", () => {
    expect(safeAmenities({ restroom: "UNKNOWN", parking: "  ", overnight: "ANYTHING", checkedOn: "2026-11-29" })).toBeUndefined()
    expect(safeAmenities({ restroom: "TOILET", parking: "무료" })).toEqual({ parking: "무료" })
  })

  it("객체가 아니거나 비어 있으면 값이 없다", () => {
    expect(safeAmenities(undefined)).toBeUndefined()
    expect(safeAmenities(null)).toBeUndefined()
    expect(safeAmenities("있음")).toBeUndefined()
    expect(safeAmenities({})).toBeUndefined()
  })

  it("날짜 형식이 맞지 않으면 날짜만 버린다", () => {
    expect(safeAmenities({ parking: "무료", checkedOn: "어제" })).toEqual({ parking: "무료" })
  })
})

describe("amenityLines", () => {
  it("화장실, 주차, 밤샘 순서로 확인한 줄만 만든다", () => {
    expect(amenityLines({ restroom: "NONE", parking: "무료", overnight: "CAR_CAMPING_OK" })).toEqual([
      { label: "화장실", text: "없어요" },
      { label: "주차", text: "무료" },
      { label: "밤샘", text: "차박할 수 있어요" },
    ])
    expect(amenityLines({ parking: "자리 적음" })).toEqual([{ label: "주차", text: "자리 적음" }])
    expect(amenityLines({ restroom: "AVAILABLE" })).toEqual([{ label: "화장실", text: "있어요" }])
  })
})

describe("checkedOnText", () => {
  it("날짜를 점으로 이어 적는다", () => {
    expect(checkedOnText("2026-11-26")).toBe("2026.11.26 확인")
  })

  it("없거나 형식이 다르면 null이다", () => {
    expect(checkedOnText(undefined)).toBeNull()
    expect(checkedOnText("11/26")).toBeNull()
  })
})
