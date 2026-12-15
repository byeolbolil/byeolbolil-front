import { describe, expect, it } from "vitest"
import { socialProviders } from "./social-providers"

describe("socialProviders", () => {
  it("변수가 없으면 셋 다 보인다", () => {
    expect(socialProviders(undefined)).toEqual(["kakao", "naver", "google"])
  })
  it("적은 순서대로 보인다", () => {
    expect(socialProviders("kakao,google")).toEqual(["kakao", "google"])
    expect(socialProviders("google,kakao")).toEqual(["google", "kakao"])
  })
  it("모르는 이름과 겹친 이름은 버리고 빈칸과 대소문자는 가리지 않는다", () => {
    expect(socialProviders(" Kakao , apple,,google,kakao ")).toEqual(["kakao", "google"])
  })
  it("비어 있으면 하나도 보이지 않는다", () => {
    expect(socialProviders("")).toEqual([])
    expect(socialProviders(" , ")).toEqual([])
    expect(socialProviders("apple")).toEqual([])
  })
})
