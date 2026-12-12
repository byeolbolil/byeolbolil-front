import { describe, expect, it } from "vitest"
import { claimVisit, visitBody, visitLanding, visitSource } from "./visit-ref"

function memory(): Pick<Storage, "getItem" | "setItem"> {
  const map = new Map<string, string>()
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => void map.set(key, value) }
}

describe("visitSource", () => {
  it("허용한 출처만 돌려준다", () => {
    expect(visitSource("?ref=mcp")).toBe("mcp")
    expect(visitSource("?a=1&ref=mcp")).toBe("mcp")
    expect(visitSource("?ref=MCP")).toBe("mcp")
  })
  it("없거나 모르는 값이면 null이다", () => {
    expect(visitSource("")).toBeNull()
    expect(visitSource("?ref=")).toBeNull()
    expect(visitSource("?ref=other")).toBeNull()
    expect(visitSource("?source=mcp")).toBeNull()
    expect(visitSource("?ref=mcpx")).toBeNull()
  })
})

describe("visitLanding", () => {
  it("경로로 들어온 화면을 가른다", () => {
    expect(visitLanding("/s/12/2026-12-19")).toBe("SPOT")
    expect(visitLanding("/s/12")).toBe("SPOT")
    expect(visitLanding("/at/37.6263,128.7394")).toBe("PLACE")
    expect(visitLanding("/")).toBe("HOME")
    expect(visitLanding("/login")).toBe("HOME")
    expect(visitLanding("/spots")).toBe("HOME")
    expect(visitLanding("/atlas")).toBe("HOME")
  })
})

describe("claimVisit", () => {
  it("한 탭에서 출처마다 한 번만 true다", () => {
    const store = memory()
    expect(claimVisit(store, "mcp")).toBe(true)
    expect(claimVisit(store, "mcp")).toBe(false)
  })
  it("저장소가 없거나 던져도 던지지 않는다", () => {
    expect(claimVisit(null, "mcp")).toBe(true)
    const broken = {
      getItem: () => {
        throw new Error("denied")
      },
      setItem: () => {
        throw new Error("denied")
      },
    }
    expect(claimVisit(broken, "mcp")).toBe(true)
  })
})

describe("visitBody", () => {
  it("본문을 만든다", () => {
    expect(visitBody("?ref=mcp", "/s/12/2026-12-19")).toEqual({ source: "mcp", landing: "SPOT" })
    expect(visitBody("?ref=mcp", "/")).toEqual({ source: "mcp", landing: "HOME" })
    expect(visitBody("", "/")).toBeNull()
  })
})
