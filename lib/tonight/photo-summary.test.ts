import { describe, expect, it, vi } from "vitest"
import { chunkSpotIds, createPhotoSummaryStore, galleryOf, slidesOf, unwrapPhotoSummary, type PhotoSummary } from "./photo-summary"
import type { SpotReport } from "./reports"

const photo = (mediaId: number) => ({
  mediaId,
  reportId: 14,
  url: `https://img.test/${mediaId}.jpg`,
  thumbUrl: `https://img.test/${mediaId}-s.jpg`,
  width: 2048,
  height: 1365,
  nickname: "별지기",
  nightDate: "2026-11-27",
})
const summary = (spotId: number, photoCount = 1): PhotoSummary => ({ spotId, photoCount, latest: [photo(spotId * 10)] })

/** 미룬 일을 손으로 돌리는 저장소 */
function storeWith(fetch: (ids: number[]) => Promise<PhotoSummary[]>) {
  const queue: Array<() => void> = []
  const store = createPhotoSummaryStore(fetch, (run) => queue.push(run))
  const runQueued = () => queue.splice(0).forEach((run) => run())
  return { store, runQueued }
}
const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0))

describe("unwrapPhotoSummary", () => {
  it("명소별 요약을 꺼내고 사진이 없는 항목은 버린다", () => {
    const body = { success: true, data: { spots: [summary(1, 12), { spotId: 2, photoCount: 0, latest: [] }] } }
    expect(unwrapPhotoSummary(body)).toEqual([summary(1, 12)])
  })

  it("모양이 다르면 null", () => {
    expect(unwrapPhotoSummary({ success: false })).toBeNull()
    expect(unwrapPhotoSummary(null)).toBeNull()
  })
})

describe("chunkSpotIds", () => {
  it("겹치는 번호를 빼고 50개씩 나눈다", () => {
    const ids = [...Array.from({ length: 120 }, (_, index) => index + 1), 3, 3]
    const chunks = chunkSpotIds(ids)
    expect(chunks.map((chunk) => chunk.length)).toEqual([50, 50, 20])
    expect(chunks.flat()).toHaveLength(120)
  })

  it("50개면 한 번이다", () => {
    expect(chunkSpotIds(Array.from({ length: 50 }, (_, index) => index))).toHaveLength(1)
  })
})

describe("createPhotoSummaryStore", () => {
  it("같은 차례의 요청을 한 번에 묻고, 받은 명소는 다시 묻지 않는다", async () => {
    const fetch = vi.fn(async (ids: number[]) => ids.filter((id) => id !== 2).map((id) => summary(id)))
    const { store, runQueued } = storeWith(fetch)
    store.request(1)
    store.request(2)
    store.request(1)
    expect(store.get(1)).toBeUndefined()
    runQueued()
    await flushPromises()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith([1, 2])
    expect(store.get(1)).toEqual(summary(1))
    expect(store.get(2)).toBeNull()

    store.request(1)
    store.request(2)
    store.request(3)
    runQueued()
    await flushPromises()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch).toHaveBeenLastCalledWith([3])
  })

  it("묻는 중인 명소는 다시 묻지 않는다", async () => {
    let answer: (value: PhotoSummary[]) => void = () => {}
    const fetch = vi.fn(() => new Promise<PhotoSummary[]>((resolve) => (answer = resolve)))
    const { store, runQueued } = storeWith(fetch)
    store.request(5)
    runQueued()
    store.request(5)
    runQueued()
    expect(fetch).toHaveBeenCalledTimes(1)
    answer([summary(5)])
    await flushPromises()
    expect(store.get(5)).toEqual(summary(5))
  })

  it("받지 못하면 사진이 없는 것으로 두고 알린다", async () => {
    const { store, runQueued } = storeWith(async () => {
      throw new Error("down")
    })
    const listener = vi.fn()
    store.subscribe(listener)
    store.request(7)
    runQueued()
    await flushPromises()
    expect(store.get(7)).toBeNull()
    expect(listener).toHaveBeenCalled()
  })

  it("잊으면 다시 묻고, 잊기 전에 묻던 답은 버린다", async () => {
    let answer: (value: PhotoSummary[]) => void = () => {}
    const fetch = vi.fn(() => new Promise<PhotoSummary[]>((resolve) => (answer = resolve)))
    const { store, runQueued } = storeWith(fetch)
    store.request(1)
    runQueued()
    store.clear()
    answer([summary(1)])
    await flushPromises()
    expect(store.get(1)).toBeUndefined()
    store.request(1)
    runQueued()
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})

describe("galleryOf", () => {
  const media = (mediaId: number, extra: Partial<SpotReport["media"][number]> = {}) => ({
    mediaId,
    kind: "PHOTO" as const,
    url: `u${mediaId}`,
    thumbUrl: `t${mediaId}`,
    contentType: "image/jpeg",
    width: 1,
    height: 1,
    durationSeconds: null,
    shot: null,
    gear: null,
    hidden: false,
    ...extra,
  })
  const report = (reportId: number, items: SpotReport["media"]): SpotReport => ({
    reportId,
    nightDate: "2026-11-27",
    nickname: "별지기",
    outcome: "CLEAR",
    conditions: [],
    text: null,
    media: items,
  })

  it("후기 순서대로 사진만 늘어놓고 영상과 가려진 사진은 뺀다", () => {
    const reports = [
      report(1, [media(1), media(2, { kind: "VIDEO" }), media(3)]),
      report(2, [media(4, { hidden: true })]),
      report(3, [media(5)]),
    ]
    expect(galleryOf(reports).map((item) => [item.report.reportId, item.mediaIndex])).toEqual([
      [1, 0],
      [1, 2],
      [3, 0],
    ])
  })

  it("후기 하나의 칸은 영상까지 모두다", () => {
    expect(slidesOf(report(1, [media(1), media(2, { kind: "VIDEO" })])).map((item) => item.mediaIndex)).toEqual([0, 1])
  })
})
