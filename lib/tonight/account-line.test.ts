import { describe, expect, it } from "vitest"
import { accountLine } from "./account-line"

describe("accountLine", () => {
  it("이메일 회원은 이메일만 적는다", () => {
    expect(accountLine("LOCAL", "star@example.com")).toBe("star@example.com")
  })

  it("소셜 회원은 제공자 이름과 이메일을 적는다", () => {
    expect(accountLine("NAVER", "star@naver.com")).toBe("네이버 계정 · star@naver.com")
    expect(accountLine("KAKAO", "star@kakao.com")).toBe("카카오 계정 · star@kakao.com")
    expect(accountLine("GOOGLE", "star@gmail.com")).toBe("구글 계정 · star@gmail.com")
  })

  it("제공자가 이메일을 주지 않았으면 제공자 이름만 적는다", () => {
    expect(accountLine("KAKAO", undefined)).toBe("카카오 계정")
    expect(accountLine("NAVER", "  ")).toBe("네이버 계정")
  })

  it("아는 값이 없으면 줄을 두지 않는다", () => {
    expect(accountLine(undefined, undefined)).toBeNull()
    expect(accountLine("LOCAL", null)).toBeNull()
    expect(accountLine(42, 7)).toBeNull()
  })
})
