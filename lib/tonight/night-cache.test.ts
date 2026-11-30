import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import recorded from "./__fixtures__/tonight-2026-11-24.json"
import { DETAIL_FIELDS, nightUrl, unwrapNight } from "./api"
import {
  cachedNight,
  clearNights,
  FRESH_MS,
  loadNight,
  type NightFetcher,
  prefetchNights,
  resetNightCacheForTest,
  setNightClockForTest,
} from "./night-cache"
import type { NightRecommendation } from "./types"

const QUERY = { lat: 37.55, lon: 126.91 }
const full = unwrapNight(recorded)

/** 그 날짜의 밤. detail이 false면 서버처럼 명소 소개를 뺀다 */
function nightOn(date: string, detail: boolean): NightRecommendation {
  const places = full.places.map((place) => {
    if (detail) return place
    const brief = { ...place }
    for (const field of DETAIL_FIELDS) delete brief[field]
    return brief
  })
  return { ...full, date, places }
}

function fakeFetcher() {
  return vi.fn<NightFetcher>(async (date, detail) => nightOn(date ?? "2026-11-24", detail))
}

let clock = 0
beforeEach(() => {
  resetNightCacheForTest()
  clock = 1_000_000
  setNightClockForTest(() => clock)
})
afterEach(() => resetNightCacheForTest())

describe("받은 밤 기억하기", () => {
  it("한 번 받은 밤은 다시 받지 않는다", async () => {
    const fetcher = fakeFetcher()
    await loadNight("2026-11-26", QUERY, "guest", fetcher)
    const again = await loadNight("2026-11-26", QUERY, "guest", fetcher)

    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(again.date).toBe("2026-11-26")
    expect(cachedNight("2026-11-26", QUERY, "guest")).toBe(again)
  })

  it("오늘 밤은 날짜 없이 받아도 그 날짜로 다시 찾을 수 있다", async () => {
    const fetcher = fakeFetcher()
    await loadNight(null, QUERY, "guest", fetcher)

    expect(cachedNight("2026-11-24", QUERY, "guest")?.date).toBe("2026-11-24")
  })

  it("조건이 다르면 다른 밤이다", async () => {
    const fetcher = fakeFetcher()
    await loadNight("2026-11-26", QUERY, "guest", fetcher)

    expect(cachedNight("2026-11-26", { ...QUERY, maxTravelMinutes: 60 }, "guest")).toBeNull()
  })

  it("오래된 밤은 버리고 다시 받는다", async () => {
    const fetcher = fakeFetcher()
    await loadNight("2026-11-26", QUERY, "guest", fetcher)
    clock += FRESH_MS + 1

    expect(cachedNight("2026-11-26", QUERY, "guest")).toBeNull()
    await loadNight("2026-11-26", QUERY, "guest", fetcher)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it("로그인 상태가 바뀌면 모두 버린다", async () => {
    const fetcher = fakeFetcher()
    await loadNight("2026-11-26", QUERY, "member", fetcher)
    expect(cachedNight("2026-11-27", QUERY, "guest")).toBeNull()

    expect(cachedNight("2026-11-26", QUERY, "member")).toBeNull()
  })

  it("비우면 다시 받는다", async () => {
    const fetcher = fakeFetcher()
    await loadNight("2026-11-26", QUERY, "guest", fetcher)
    clearNights()

    expect(cachedNight("2026-11-26", QUERY, "guest")).toBeNull()
  })
})

describe("미리 받기", () => {
  it("소개를 빼고 차례로 받고, 이미 받은 밤은 건너뛴다", async () => {
    const fetcher = fakeFetcher()
    await loadNight("2026-11-24", QUERY, "guest", fetcher)
    await prefetchNights(["2026-11-24", "2026-11-25", "2026-11-26"], QUERY, "guest", fetcher)

    expect(fetcher.mock.calls.map(([date, detail]) => [date, detail])).toEqual([
      ["2026-11-24", true],
      ["2026-11-25", false],
      ["2026-11-26", false],
    ])
  })

  it("미리 받은 밤에 처음 받은 밤의 소개를 채워 보여 준다", async () => {
    const fetcher = fakeFetcher()
    await loadNight("2026-11-24", QUERY, "guest", fetcher)
    await prefetchNights(["2026-11-25"], QUERY, "guest", fetcher)

    const night = await loadNight("2026-11-25", QUERY, "guest", fetcher)
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(night.date).toBe("2026-11-25")
    expect(night.places).toEqual(full.places)
  })

  it("소개를 모르는 장소가 있으면 그 밤을 소개까지 다시 받는다", async () => {
    const fetcher = fakeFetcher()
    await prefetchNights(["2026-11-25"], QUERY, "guest", fetcher)

    expect(cachedNight("2026-11-25", QUERY, "guest")).toBeNull()
    const night = await loadNight("2026-11-25", QUERY, "guest", fetcher)
    expect(fetcher.mock.calls.at(-1)).toEqual(["2026-11-25", true, undefined])
    expect(night.places).toEqual(full.places)
  })

  it("미리 받는 중인 밤을 고르면 그 요청을 기다려 쓴다", async () => {
    let release: (value: NightRecommendation) => void = () => {}
    const fetcher = vi.fn<NightFetcher>(async (date, detail) =>
      detail ? nightOn(date ?? "2026-11-24", true) : new Promise((resolve) => (release = resolve)),
    )
    await loadNight("2026-11-24", QUERY, "guest", fetcher)
    const prefetching = prefetchNights(["2026-11-25"], QUERY, "guest", fetcher)
    const chosen = loadNight("2026-11-25", QUERY, "guest", fetcher)
    release(nightOn("2026-11-25", false))

    expect((await chosen).date).toBe("2026-11-25")
    await prefetching
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it("멈추면 다음 밤으로 넘어가지 않지만 받고 있던 요청은 끝까지 받는다", async () => {
    const controller = new AbortController()
    const fetcher = vi.fn<NightFetcher>(async (date, detail) => {
      controller.abort()
      return nightOn(date ?? "2026-11-24", detail)
    })
    await prefetchNights(["2026-11-25", "2026-11-26"], QUERY, "guest", fetcher, controller.signal)

    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher.mock.calls[0][2]).toBeUndefined()
  })

  it("받지 못한 밤은 건너뛰고 다음 밤을 받는다", async () => {
    const fetcher = vi.fn<NightFetcher>(async (date, detail) => {
      if (date === "2026-11-25") throw new Error("실패")
      return nightOn(date ?? "2026-11-24", detail)
    })
    await prefetchNights(["2026-11-25", "2026-11-26"], QUERY, "guest", fetcher)

    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})

describe("요청 주소", () => {
  it("소개를 빼고 받을 때만 detail=false를 붙인다", () => {
    expect(nightUrl("2026-11-26", {}, false)).toBe("/api/v1/recommendations/nights/2026-11-26?detail=false")
    expect(nightUrl("2026-11-26", {})).toBe("/api/v1/recommendations/nights/2026-11-26")
  })
})
