import { describe, expect, it } from "vitest"
import { forecastConfidence } from "./forecast-confidence"

describe("forecastConfidence", () => {
  const tonight = "2026-12-02"

  it("내일 밤까지는 높다", () => {
    expect(forecastConfidence(tonight, "2026-12-02")).toBe("high")
    expect(forecastConfidence(tonight, "2026-12-03")).toBe("high")
  })

  it("모레부터 사흘 뒤까지는 보통이다", () => {
    expect(forecastConfidence(tonight, "2026-12-04")).toBe("medium")
    expect(forecastConfidence(tonight, "2026-12-05")).toBe("medium")
  })

  it("나흘 뒤부터는 낮다", () => {
    expect(forecastConfidence(tonight, "2026-12-06")).toBe("low")
    expect(forecastConfidence(tonight, "2026-12-08")).toBe("low")
  })

  it("달이 바뀌어도 날짜 차이로 센다", () => {
    expect(forecastConfidence("2026-11-30", "2026-12-02")).toBe("medium")
  })
})
