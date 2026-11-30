import { describe, expect, it } from "vitest"
import { COORDINATE_AREA, coordinateLabel, coordinateQuery, inCoordinateArea, parseCoordinateInput } from "./coordinate-input"

function close(raw: string, lat: number, lon: number) {
  const position = parseCoordinateInput(raw)
  expect(position, raw).not.toBeNull()
  expect(position!.lat).toBeCloseTo(lat, 5)
  expect(position!.lon).toBeCloseTo(lon, 5)
}

describe("parseCoordinateInput", () => {
  it("소수 둘을 쉼표나 띄어쓰기로 나눈 모양을 읽는다", () => {
    close("35.79, 127.37", 35.79, 127.37)
    close("35.79,127.37", 35.79, 127.37)
    close("35.79 127.37", 35.79, 127.37)
    close("  35.7931 ,  127.3794  ", 35.7931, 127.3794)
    close("35.79;127.37", 35.79, 127.37)
    close("37 127", 37, 127)
    close("-33.86, 151.21", -33.86, 151.21)
  })

  it("반구 글자를 앞이나 뒤에 붙인 모양을 읽는다", () => {
    close("N 35.79 E 127.37", 35.79, 127.37)
    close("N35.79 E127.37", 35.79, 127.37)
    close("N35.79E127.37", 35.79, 127.37)
    close("35.79N 127.37E", 35.79, 127.37)
    close("35.79N127.37E", 35.79, 127.37)
    close("n 35.79, e 127.37", 35.79, 127.37)
    close("북위 35.79 동경 127.37", 35.79, 127.37)
    close("35.79°N 127.37°E", 35.79, 127.37)
  })

  it("반구 글자가 있으면 경도를 먼저 적어도 위도와 경도를 바로 놓는다", () => {
    close("E 127.37 N 35.79", 35.79, 127.37)
    close("127.37E, 35.79N", 35.79, 127.37)
    // 한쪽에만 글자가 있으면 다른 쪽은 남은 축이다
    close("127.37E 35.79", 35.79, 127.37)
  })

  it("남위와 서경은 음수다", () => {
    close("S 33.86 E 151.21", -33.86, 151.21)
    close("40.71N 74.01W", 40.71, -74.01)
  })

  it("도분초와 도분을 읽는다", () => {
    close(`35°47'35"N 127°22'46"E`, 35 + 47 / 60 + 35 / 3600, 127 + 22 / 60 + 46 / 3600)
    close(`35° 47' 35" N, 127° 22' 46" E`, 35 + 47 / 60 + 35 / 3600, 127 + 22 / 60 + 46 / 3600)
    close(`N 35°47'35" E 127°22'46"`, 35 + 47 / 60 + 35 / 3600, 127 + 22 / 60 + 46 / 3600)
    close(`35°47'35"N127°22'46"E`, 35 + 47 / 60 + 35 / 3600, 127 + 22 / 60 + 46 / 3600)
    close(`35°47.5'N 127°22.8'E`, 35 + 47.5 / 60, 127 + 22.8 / 60)
    close(`35°47'35.4"N 127°22'46.2"E`, 35 + 47 / 60 + 35.4 / 3600, 127 + 22 / 60 + 46.2 / 3600)
    // 지도 앱에서 복사하면 따옴표 대신 프라임 기호가 오기도 한다
    close("35°47′35″N 127°22′46″E", 35 + 47 / 60 + 35 / 3600, 127 + 22 / 60 + 46 / 3600)
    close("35°47'35''N 127°22'46''E", 35 + 47 / 60 + 35 / 3600, 127 + 22 / 60 + 46 / 3600)
  })

  it("위도 90, 경도 180까지 받고 넘으면 버린다", () => {
    close("90, 180", 90, 180)
    close("-90, -180", -90, -180)
    expect(parseCoordinateInput("90.0001, 127")).toBeNull()
    expect(parseCoordinateInput("35, 180.0001")).toBeNull()
    expect(parseCoordinateInput("127.37, 35.79")).toBeNull()
  })

  it("분과 초가 60을 넘거나 자리가 맞지 않으면 버린다", () => {
    expect(parseCoordinateInput(`35°60'00"N 127°22'46"E`)).toBeNull()
    expect(parseCoordinateInput(`35°47'60"N 127°22'46"E`)).toBeNull()
    expect(parseCoordinateInput(`35.5°47'N 127°22'E`)).toBeNull()
    expect(parseCoordinateInput(`35°47.5'35"N 127°22'46"E`)).toBeNull()
    // 도 기호 없이 분만 적은 것은 읽지 않는다
    expect(parseCoordinateInput(`35 47'N 127 22'E`)).toBeNull()
  })

  it("같은 축을 두 번 적거나 반구 글자와 음수를 함께 쓰면 버린다", () => {
    expect(parseCoordinateInput("N 35 N 37")).toBeNull()
    expect(parseCoordinateInput("127E 128E")).toBeNull()
    expect(parseCoordinateInput("N -35 E 127")).toBeNull()
    expect(parseCoordinateInput("-35N 127E")).toBeNull()
  })

  it("좌표가 아닌 입력은 버린다", () => {
    for (const junk of [
      "",
      "   ",
      "35.79",
      "35.79,",
      ", 127.37",
      "35.79127.37",
      "35.79, 127.37, 10",
      "덕유산",
      "정천면 망향의 광장",
      "35.79 덕유산",
      "35.79, 127.37a",
      "1e2, 3",
      "35..79, 127.37",
      "35.79.1, 127.37",
      "0x23, 127",
      "Infinity, 127",
      "N, E",
      "35.79 X 127.37",
      "1".repeat(70),
    ]) {
      expect(parseCoordinateInput(junk), junk).toBeNull()
    }
  })
})

describe("inCoordinateArea", () => {
  it("하늘 밝기 격자의 범위 안이면 참이고 경계는 안으로 친다", () => {
    expect(inCoordinateArea({ lat: 35.79, lon: 127.37 })).toBe(true)
    expect(inCoordinateArea({ lat: COORDINATE_AREA.south, lon: COORDINATE_AREA.west })).toBe(true)
    expect(inCoordinateArea({ lat: COORDINATE_AREA.north, lon: COORDINATE_AREA.east })).toBe(true)
    expect(inCoordinateArea({ lat: COORDINATE_AREA.south - 0.0001, lon: 127 })).toBe(false)
    expect(inCoordinateArea({ lat: COORDINATE_AREA.north + 0.0001, lon: 127 })).toBe(false)
    expect(inCoordinateArea({ lat: 36, lon: COORDINATE_AREA.west - 0.0001 })).toBe(false)
    expect(inCoordinateArea({ lat: 36, lon: COORDINATE_AREA.east + 0.0001 })).toBe(false)
  })
})

describe("coordinateQuery", () => {
  it("범위 안의 좌표만 돌려준다", () => {
    expect(coordinateQuery("35.79, 127.37")).toEqual({ lat: 35.79, lon: 127.37 })
    expect(coordinateQuery("40.71N 74.01W")).toBeNull()
    expect(coordinateQuery("12 34")).toBeNull()
    expect(coordinateQuery("덕유산")).toBeNull()
  })
})

describe("coordinateLabel", () => {
  it("소수 넷째 자리까지 적는다", () => {
    expect(coordinateLabel({ lat: 35.79312, lon: 127.37938 })).toBe("35.7931, 127.3794")
    expect(coordinateLabel({ lat: 37, lon: 127.5 })).toBe("37.0000, 127.5000")
  })
})
