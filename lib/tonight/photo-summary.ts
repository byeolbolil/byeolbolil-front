/**
 * 명소마다 올라온 공개 사진의 수와 최근 사진 몇 장(백엔드 GET /api/v1/reports/photos/summary).
 * 장소 화면 맨 위와 목록 줄의 작은 사진이 쓴다. 한 화면에 보이는 명소를 모아 한 번에 묻고, 받은 명소는 다시 묻지 않는다.
 * 받지 못하면 그 명소는 사진이 없는 것으로 둔다. 사진은 덤이라 화면을 막지 않는다.
 */
import type { SpotReport } from "./reports"

export interface SummaryPhoto {
  mediaId: number
  reportId: number
  url: string
  thumbUrl: string
  width: number
  height: number
  nickname: string
  /** 다녀온 밤 */
  nightDate: string
}

export interface PhotoSummary {
  spotId: number
  photoCount: number
  /** 다녀온 밤이 늦은 것부터 다섯 장까지 */
  latest: SummaryPhoto[]
}

/** 서버가 한 번에 받는 명소 수 */
export const SUMMARY_BATCH = 50

/** 응답 본문에서 명소별 요약을 꺼낸다. 모양이 다르면 null. 사진이 없는 항목은 버린다 */
export function unwrapPhotoSummary(body: unknown): PhotoSummary[] | null {
  const data = (body as { data?: { spots?: unknown } } | null)?.data
  if (!data || !Array.isArray(data.spots)) return null
  return (data.spots as Partial<PhotoSummary>[])
    .filter((item): item is PhotoSummary => typeof item?.spotId === "number" && Array.isArray(item.latest))
    .map((item) => ({ ...item, latest: item.latest.filter((photo) => Boolean(photo?.thumbUrl && photo.url)) }))
    .filter((item) => item.latest.length > 0)
}

/** 명소 번호를 한 번에 물을 만큼씩 나눈다. 같은 번호는 한 번만 넣는다 */
export function chunkSpotIds(ids: Iterable<number>, size = SUMMARY_BATCH): number[][] {
  const unique = [...new Set(ids)]
  const chunks: number[][] = []
  for (let index = 0; index < unique.length; index += size) chunks.push(unique.slice(index, index + size))
  return chunks
}

/** 받기 전이면 undefined, 사진이 없거나 받지 못했으면 null */
export type SummaryValue = PhotoSummary | null | undefined

export interface PhotoSummaryStore {
  get(spotId: number): SummaryValue
  /** 아직 받지 않은 명소면 다음 차례에 모아서 묻는다 */
  request(spotId: number): void
  subscribe(listener: () => void): () => void
  /** 후기가 바뀌었을 때. 받은 것을 모두 잊는다. 보이는 줄이 다시 묻는다 */
  clear(): void
}

/**
 * 요약을 모아서 묻는 저장소. 같은 차례에 들어온 요청을 `schedule`로 미뤄 한 번(50개씩)에 묻는다.
 * 묻는 중인 명소는 다시 묻지 않고, 실패한 명소는 사진이 없는 것으로 적어 둔다.
 */
export function createPhotoSummaryStore(
  fetch: (spotIds: number[]) => Promise<PhotoSummary[]>,
  schedule: (run: () => void) => void = (run) => setTimeout(run, 0),
): PhotoSummaryStore {
  const values = new Map<number, PhotoSummary | null>()
  const asking = new Set<number>()
  const pending = new Set<number>()
  const listeners = new Set<() => void>()
  let generation = 0
  let scheduled = false
  const notify = () => listeners.forEach((listener) => listener())

  const flush = () => {
    scheduled = false
    const ids = [...pending]
    pending.clear()
    const asked = generation
    for (const chunk of chunkSpotIds(ids)) {
      chunk.forEach((id) => asking.add(id))
      const settle = (found: PhotoSummary[]) => {
        chunk.forEach((id) => asking.delete(id))
        // 묻는 사이에 잊으라고 했으면 이 답은 버린다
        if (asked !== generation) return
        const byId = new Map(found.map((item) => [item.spotId, item]))
        for (const id of chunk) values.set(id, byId.get(id) ?? null)
        notify()
      }
      fetch(chunk).then(settle, () => settle([]))
    }
  }

  return {
    get: (spotId) => (values.has(spotId) ? values.get(spotId) : undefined),
    request(spotId) {
      if (values.has(spotId) || asking.has(spotId) || pending.has(spotId)) return
      pending.add(spotId)
      if (!scheduled) {
        scheduled = true
        schedule(flush)
      }
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    clear() {
      generation += 1
      values.clear()
      asking.clear()
      notify()
    },
  }
}

/** 장소 화면의 사진 격자와 큰 사진 보기가 쓰는 한 칸. 같은 후기의 사진이 여럿이면 후기가 되풀이된다 */
export interface GalleryItem {
  report: SpotReport
  /** 그 후기의 `media` 안에서의 순서 */
  mediaIndex: number
}

/** 후기들에 붙은 사진(영상과 가려진 것은 뺀다)을 후기 순서대로 늘어놓는다 */
export function galleryOf(reports: readonly SpotReport[]): GalleryItem[] {
  return reports.flatMap((report) =>
    (report.media ?? [])
      .map((media, mediaIndex) => ({ media, mediaIndex }))
      .filter(({ media }) => media.kind === "PHOTO" && !media.hidden && Boolean(media.thumbUrl))
      .map(({ mediaIndex }) => ({ report, mediaIndex })),
  )
}

/** 후기 하나에 붙은 사진과 영상을 모두 큰 사진 보기의 칸으로 */
export function slidesOf(report: SpotReport): GalleryItem[] {
  return (report.media ?? []).map((_, mediaIndex) => ({ report, mediaIndex }))
}
