import { afterEach, describe, expect, it, vi } from "vitest"
import recorded from "./__fixtures__/tonight-2026-11-24.json"
import { fetchNight, fetchNightSummary, knownClosedPlaces, NightApiError, nightSummaryUrl, nightUrl, unwrapNight, unwrapNightSummary } from "./api"

describe("요청 주소", () => {
  it("날짜가 없으면 오늘 밤이다", () => {
    expect(nightUrl(null, {})).toBe("/api/v1/recommendations/tonight")
  })

  it("날짜가 있으면 그 밤이다", () => {
    expect(nightUrl("2026-11-26", {})).toBe("/api/v1/recommendations/nights/2026-11-26")
  })

  it("쿼리를 붙인다", () => {
    expect(
      nightUrl(null, { lat: 37.55, lon: 126.91, minClearHours: 3, preferBefore: "02:00", maxTravelMinutes: 180 }),
    ).toBe("/api/v1/recommendations/tonight?lat=37.55&lon=126.91&minClearHours=3&preferBefore=02%3A00&maxTravelMinutes=180")
  })

  it("위도와 경도는 둘 다 있을 때만 보낸다", () => {
    expect(nightUrl(null, { lat: 37.55 })).toBe("/api/v1/recommendations/tonight")
    expect(nightUrl(null, { lon: 126.91 })).toBe("/api/v1/recommendations/tonight")
  })
})

describe("응답 꺼내기", () => {
  it("공통 봉투에서 data를 꺼낸다", () => {
    const night = unwrapNight(recorded)
    expect(night.date).toBe("2026-11-24")
    expect(night.criteria).toEqual({ minClearHours: 3, preferBefore: "02:00", maxTravelMinutes: null })
    expect(night.candidateCount).toBe(64)
    expect(night.places).toHaveLength(4)
    expect(night.places[0].forecastSource).toBe("OPEN_METEO")
    expect(night.places[0].hours).toHaveLength(13)
  })

  it("추천 시간이 없는 장소는 bestWindow가 빠져 있다", () => {
    const cloudy = unwrapNight(recorded).places[3]
    expect(cloudy.level).toBe("NO")
    expect("bestWindow" in cloudy).toBe(false)
  })

  it.each([
    ["null", null],
    ["실패 봉투", { success: false, status: 400, message: "x" }],
    ["data 없음", { success: true, status: 200 }],
    ["places 없음", { success: true, data: { date: "2026-11-24", criteria: {} } }],
  ])("모양이 다르면 받지 않는다: %s", (_, body) => {
    expect(() => unwrapNight(body)).toThrow(NightApiError)
  })
})

describe("밤마다의 등급", () => {
  // 백엔드 저장소의 docs/API.md "밤마다 가장 좋은 등급"에 실린 응답에서 넷째 밤부터 등급을 뺀 것
  const body = {
    success: true,
    status: 200,
    message: "요청이 성공적으로 처리되었습니다.",
    data: {
      startDate: "2026-11-09",
      criteria: { minClearHours: 3, preferBefore: "02:00", maxTravelMinutes: null },
      nights: [
        { date: "2026-11-09", level: "STRONG" },
        { date: "2026-11-10", level: "NO" },
        { date: "2026-11-11", level: "STRONG" },
        { date: "2026-11-12" },
      ],
    },
  }

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("밤 추천과 같은 쿼리를 날짜 없는 경로에 붙인다", () => {
    expect(nightSummaryUrl({})).toBe("/api/v1/recommendations/nights")
    expect(nightSummaryUrl({ lat: 37.55, lon: 126.91, maxTravelMinutes: 180 })).toBe(
      "/api/v1/recommendations/nights?lat=37.55&lon=126.91&maxTravelMinutes=180",
    )
  })

  it("등급이 빠진 밤은 등급 없이 남긴다", () => {
    expect(unwrapNightSummary(body)).toEqual({
      startDate: "2026-11-09",
      nights: [
        { date: "2026-11-09", level: "STRONG" },
        { date: "2026-11-10", level: "NO" },
        { date: "2026-11-11", level: "STRONG" },
        { date: "2026-11-12" },
      ],
    })
  })

  it("별 보기 좋은 곳의 수를 받고, 정수가 아니면 버린다", () => {
    const counted = {
      ...body,
      data: { ...body.data, nights: [{ date: "2026-11-09", level: "STRONG", goodCount: 8 }, { date: "2026-11-10", level: "NO", goodCount: -1 }] },
    }
    expect(unwrapNightSummary(counted).nights).toEqual([
      { date: "2026-11-09", level: "STRONG", goodCount: 8 },
      { date: "2026-11-10", level: "NO" },
    ])
  })

  it("모르는 등급은 등급이 없는 밤으로 두고, 날짜가 없는 항목은 버린다", () => {
    const odd = { ...body, data: { ...body.data, nights: [{ date: "2026-11-09", level: "SUPERB" }, { level: "GOOD" }, null] } }
    expect(unwrapNightSummary(odd).nights).toEqual([{ date: "2026-11-09" }])
  })

  it.each([
    ["null", null],
    ["실패 봉투", { success: false, status: 400, message: "x" }],
    ["nights 없음", { success: true, data: { startDate: "2026-11-09" } }],
  ])("모양이 다르면 받지 않는다: %s", (_, wrong) => {
    expect(() => unwrapNightSummary(wrong)).toThrow(NightApiError)
  })

  it("토큰이 있으면 함께 보내고 캐시를 쓰지 않는다", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => Response.json(body))
    vi.stubGlobal("fetch", fetchMock)

    const summary = await fetchNightSummary({ minClearHours: 4 }, { accessToken: "token-1" })

    expect(summary.nights).toHaveLength(4)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("/api/v1/recommendations/nights?minClearHours=4")
    expect(init?.cache).toBe("no-store")
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer token-1")
  })
})

describe("fetchNight", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  function stubFetch(response: Response | Error) {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => {
      if (response instanceof Error) throw response
      return response
    })
    vi.stubGlobal("fetch", fetchMock)
    return fetchMock
  }

  it("같은 출처 경로로 부르고 캐시를 쓰지 않는다", async () => {
    const fetchMock = stubFetch(Response.json(recorded))
    const night = await fetchNight(null, { lat: 37.55, lon: 126.91 })
    expect(night.places).toHaveLength(4)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("/api/v1/recommendations/tonight?lat=37.55&lon=126.91")
    expect(init?.cache).toBe("no-store")
    expect(new Headers(init?.headers).has("Authorization")).toBe(false)
  })

  it("토큰이 있으면 함께 보낸다", async () => {
    const fetchMock = stubFetch(Response.json(recorded))
    await fetchNight("2026-11-25", {}, { accessToken: "token-1" })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("/api/v1/recommendations/nights/2026-11-25")
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer token-1")
  })

  it("오류 응답은 상태 코드와 서버 메시지를 담아 던진다", async () => {
    stubFetch(Response.json({ success: false, status: 400, message: "오늘 밤부터 7일 안의 날짜만 볼 수 있습니다." }, { status: 400 }))
    await expect(fetchNight("2027-01-01", {})).rejects.toMatchObject({
      name: "NightApiError",
      status: 400,
      message: "오늘 밤부터 7일 안의 날짜만 볼 수 있습니다.",
    })
  })

  it("JSON이 아닌 오류 응답은 상태 코드만 전한다", async () => {
    stubFetch(new Response("Bad Gateway", { status: 502 }))
    await expect(fetchNight(null, {})).rejects.toMatchObject({ status: 502 })
  })

  it("연결하지 못하면 상태 0으로 던진다", async () => {
    stubFetch(new TypeError("Failed to fetch"))
    await expect(fetchNight(null, {})).rejects.toMatchObject({ name: "NightApiError", status: 0 })
  })

  it("취소는 오류로 바꾸지 않고 그대로 전한다", async () => {
    stubFetch(new DOMException("aborted", "AbortError"))
    await expect(fetchNight(null, {})).rejects.toMatchObject({ name: "AbortError" })
  })
})

describe("길이 막힌 명소", () => {
  const base = { spotId: 68, name: "남원 정령치휴게소", latitude: 35.36, longitude: 127.52, closedFrom: "2026-11-19", closedUntil: "2027-03-31" }

  it("예전 응답처럼 없으면 빈 배열이다", () => {
    expect(knownClosedPlaces(undefined)).toEqual([])
    expect(unwrapNight(recorded).closedPlaces).toEqual([])
  })

  it("공지는 제목과 주소가 다 있을 때만 남긴다", () => {
    const [withNotice, partial] = knownClosedPlaces([
      { ...base, notice: { title: "통제 안내", url: "https://example.com/notice" } },
      { ...base, spotId: 70, notice: { title: "제목만" } },
    ])
    expect(withNotice.notice).toEqual({ title: "통제 안내", url: "https://example.com/notice" })
    expect(partial.notice).toBeUndefined()
  })

  it("좌표나 기간이 빠진 항목은 버린다", () => {
    expect(knownClosedPlaces([{ ...base, latitude: undefined }, { ...base, closedUntil: null }, "x"])).toEqual([])
  })
})
