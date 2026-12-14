import { afterEach, describe, expect, it, vi } from "vitest"
import { claimEvent, isDirectionsHref, reportEvent, USAGE_EVENTS } from "./usage-events"

function memory(): Pick<Storage, "getItem" | "setItem"> {
  const map = new Map<string, string>()
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => void map.set(key, value) }
}

describe("USAGE_EVENTS", () => {
  it("백엔드가 받는 이름과 같다", () => {
    expect([...USAGE_EVENTS].sort()).toEqual(
      ["ALERT_ON", "DIRECTIONS", "LOGIN_OPEN", "NEXT_NIGHT", "NIGHT_CHANGE", "PLACE_OPEN", "SAVE", "SHARE", "SIGNUP_DONE"].sort(),
    )
  })
})

describe("claimEvent", () => {
  it("한 탭에서 이름마다 한 번만 true다", () => {
    const store = memory()
    expect(claimEvent(store, "SHARE")).toBe(true)
    expect(claimEvent(store, "SHARE")).toBe(false)
    expect(claimEvent(store, "SAVE")).toBe(true)
  })
  it("방문 출처와 키가 겹치지 않는다", () => {
    const store = memory()
    store.setItem("bb.visitRef.share", "1")
    expect(claimEvent(store, "SHARE")).toBe(true)
  })
  it("저장소가 없거나 던지면 한 번 보내는 쪽을 택한다", () => {
    expect(claimEvent(null, "SHARE")).toBe(true)
    const broken = {
      getItem: () => {
        throw new Error("denied")
      },
      setItem: () => {
        throw new Error("denied")
      },
    }
    expect(claimEvent(broken, "SHARE")).toBe(true)
  })
})

describe("isDirectionsHref", () => {
  it("카카오맵 길찾기 링크만 고른다", () => {
    expect(isDirectionsHref("https://map.kakao.com/link/to/%EC%95%88%EB%B0%98%EB%8D%B0%EA%B8%B0,37.6,128.7")).toBe(true)
    expect(isDirectionsHref("https://map.kakao.com/link/roadview/37.6,128.7")).toBe(false)
    expect(isDirectionsHref("/s/1")).toBe(false)
    expect(isDirectionsHref(null)).toBe(false)
  })
})

describe("reportEvent", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("탭에서 처음 일어난 일만 쿠키 없이 keepalive로 보낸다", () => {
    const fetch = vi.fn(() => Promise.resolve(new Response(null, { status: 200 })))
    vi.stubGlobal("window", {})
    vi.stubGlobal("fetch", fetch)
    const store = memory()
    reportEvent("PLACE_OPEN", store)
    reportEvent("PLACE_OPEN", store)
    expect(fetch).toHaveBeenCalledTimes(1)
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url.endsWith("/api/v1/events")).toBe(true)
    expect(init.body).toBe('{"name":"PLACE_OPEN"}')
    expect(init.keepalive).toBe(true)
    expect(init.credentials).toBe("omit")
  })

  it("보내기가 실패하거나 던져도 던지지 않는다", async () => {
    vi.stubGlobal("window", {})
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("offline"))))
    expect(() => reportEvent("SHARE", memory())).not.toThrow()
    vi.stubGlobal("fetch", () => {
      throw new Error("no fetch")
    })
    expect(() => reportEvent("SAVE", memory())).not.toThrow()
    await Promise.resolve()
  })

  it("서버에서는 보내지 않는다", () => {
    const fetch = vi.fn()
    vi.stubGlobal("fetch", fetch)
    reportEvent("SHARE", memory())
    expect(fetch).not.toHaveBeenCalled()
  })
})
