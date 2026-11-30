import { describe, expect, it } from "vitest"
import { isTokenStale, tokenExpiresAt, TOKEN_EXPIRY_MARGIN_MS } from "./token"

/** 서버가 주는 것과 같은 모양(base64url, 패딩 없음)의 토큰 */
function tokenWith(claims: object): string {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
  return `${encode({ alg: "HS256" })}.${encode(claims)}.signature`
}

describe("tokenExpiresAt", () => {
  it("exp를 ms로 돌려준다", () => {
    expect(tokenExpiresAt(tokenWith({ sub: "1", exp: 1_800_000_000 }))).toBe(1_800_000_000_000)
  })

  it("base64url 글자(-, _)가 든 토큰도 읽는다", () => {
    // "?>~" 같은 글자가 들어가면 base64에 +나 /가 생긴다
    expect(tokenExpiresAt(tokenWith({ sub: "??>>~~", exp: 1_800_000_000 }))).toBe(1_800_000_000_000)
  })

  it("JWT가 아니거나 exp가 없으면 null이다", () => {
    expect(tokenExpiresAt("scenario-token")).toBeNull()
    expect(tokenExpiresAt("a.b.c")).toBeNull()
    expect(tokenExpiresAt(tokenWith({ sub: "1" }))).toBeNull()
    expect(tokenExpiresAt(tokenWith({ exp: "soon" }))).toBeNull()
  })
})

describe("isTokenStale", () => {
  const exp = 1_800_000_000
  const token = tokenWith({ exp })

  it("만료가 여유보다 멀면 그대로 쓴다", () => {
    expect(isTokenStale(token, exp * 1000 - TOKEN_EXPIRY_MARGIN_MS - 1)).toBe(false)
  })

  it("여유 안으로 들어오면 다시 받는다", () => {
    expect(isTokenStale(token, exp * 1000 - TOKEN_EXPIRY_MARGIN_MS)).toBe(true)
    expect(isTokenStale(token, exp * 1000 + 60_000)).toBe(true)
  })

  it("만료 시각을 모르는 토큰은 그대로 보낸다", () => {
    expect(isTokenStale("scenario-token", Date.now())).toBe(false)
  })
})
