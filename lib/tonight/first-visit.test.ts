import { describe, expect, it } from "vitest"
import {
  FIRST_GUIDE_KEY,
  FIRST_GUIDE_SHOWN_KEY,
  FIRST_GUIDE_VERSION,
  claimFirstGuide,
  firstGuideHidden,
  setFirstGuideHidden,
} from "./first-visit"

function memoryStore(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  }
}
const fail = () => {
  throw new Error("저장소를 쓸 수 없음")
}
const brokenStore = { getItem: fail, setItem: fail, removeItem: fail }

describe("다시 보지 않기", () => {
  it("고르기 전에는 숨기지 않는다", () => {
    expect(firstGuideHidden(memoryStore())).toBe(false)
  })

  it("고르면 남고, 풀면 지워진다", () => {
    const local = memoryStore()
    expect(setFirstGuideHidden(local, true)).toBe(true)
    expect(local.getItem(FIRST_GUIDE_KEY)).toBe(FIRST_GUIDE_VERSION)
    expect(firstGuideHidden(local)).toBe(true)
    expect(setFirstGuideHidden(local, false)).toBe(true)
    expect(firstGuideHidden(local)).toBe(false)
  })

  it("예전 판에서 고른 것은 치지 않는다", () => {
    expect(firstGuideHidden(memoryStore({ [FIRST_GUIDE_KEY]: "0" }))).toBe(false)
  })

  it("저장소를 쓸 수 없으면 고르지 않은 것이고, 남기지도 못한다", () => {
    expect(firstGuideHidden(null)).toBe(false)
    expect(firstGuideHidden(brokenStore)).toBe(false)
    expect(setFirstGuideHidden(null, true)).toBe(false)
    expect(setFirstGuideHidden(brokenStore, true)).toBe(false)
  })
})

describe("claimFirstGuide", () => {
  it("들어오면 띄우고, 같은 방문에서는 다시 띄우지 않는다", () => {
    const local = memoryStore()
    const session = memoryStore()
    expect(claimFirstGuide(local, session)).toBe(true)
    expect(session.getItem(FIRST_GUIDE_SHOWN_KEY)).toBe("1")
    expect(claimFirstGuide(local, session)).toBe(false)
  })

  it("다음에 들어오면(새 탭) 다시 띄운다", () => {
    const local = memoryStore()
    expect(claimFirstGuide(local, memoryStore())).toBe(true)
    expect(claimFirstGuide(local, memoryStore())).toBe(true)
  })

  it("다시 보지 않기를 골랐으면 띄우지 않고, 띄웠다고 남기지도 않는다", () => {
    const session = memoryStore()
    expect(claimFirstGuide(memoryStore({ [FIRST_GUIDE_KEY]: FIRST_GUIDE_VERSION }), session)).toBe(false)
    expect(session.getItem(FIRST_GUIDE_SHOWN_KEY)).toBeNull()
  })

  it("띄웠다고 남길 수 없으면 띄우지 않는다", () => {
    expect(claimFirstGuide(memoryStore(), null)).toBe(false)
    expect(claimFirstGuide(memoryStore(), brokenStore)).toBe(false)
  })

  it("다시 보지 않기를 읽지 못해도 이번 방문에 한 번은 띄운다", () => {
    expect(claimFirstGuide(brokenStore, memoryStore())).toBe(true)
  })
})
