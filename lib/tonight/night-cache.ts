/**
 * 밤 추천을 잠깐 기억해 두고, 다른 밤을 미리 받아 둔다. 밤 고르기에서 요일을 누를 때마다 서버가 후보 100여 곳을 다시
 * 평가하느라 1초 가까이 기다리던 것을, 한 번 받은 밤은 바로 보여 주게 한다.
 *
 * 미리 받는 밤은 명소 소개(`DETAIL_FIELDS`)를 빼고 받는다(`detail=false`). 소개는 날짜와 상관없어서, 처음 받은 밤의
 * 소개를 장소별로 모아 두었다가 채운다. 채우지 못한 장소가 있으면 그 밤을 소개까지 다시 받는다.
 *
 * 예보는 시간이 지나면 틀린 정보가 되므로 오래 두지 않는다(`FRESH_MS`). 로그인 상태가 바뀌면 후보가 달라지므로 모두 버린다.
 */
import { DETAIL_FIELDS, nightUrl } from "./api"
import { placeKey } from "./place"
import type { NightPlace, NightQuery, NightRecommendation } from "./types"

/** 받은 밤을 두는 시간. 서버의 예보는 몇 시간마다 바뀌어서 몇 분은 틀린 정보가 되지 않는다 */
export const FRESH_MS = 5 * 60_000

/** 로그인 상태. 내 장소가 후보에 들어가는지가 달라진다 */
export type Viewer = "member" | "guest"

/** 한 밤을 받는다. `detail`이 false면 명소 소개를 빼고 받는다 */
export type NightFetcher = (date: string | null, detail: boolean, signal?: AbortSignal) => Promise<NightRecommendation>

type PlaceDetail = Partial<Pick<NightPlace, (typeof DETAIL_FIELDS)[number]>>

interface Entry {
  data: NightRecommendation
  at: number
  /** 소개를 채운 결과. 모든 장소를 채웠을 때만 있다. 같은 객체를 돌려줘야 화면이 쓸데없이 다시 계산하지 않는다 */
  merged?: NightRecommendation
}

const entries = new Map<string, Entry>()
const pending = new Map<string, Promise<Entry>>()
/** 장소 키별 소개. 소개가 없는 장소(직접 고른 위치)도 빈 객체로 둬서 "모름"과 구별한다 */
const details = new Map<string, PlaceDetail>()
let lastViewer: Viewer | null = null
let now: () => number = () => Date.now()

function keyOf(date: string | null, query: NightQuery, viewer: Viewer): string {
  return `${nightUrl(date, query)}#${viewer}`
}

function switchViewer(viewer: Viewer) {
  if (lastViewer !== null && lastViewer !== viewer) clearNights()
  lastViewer = viewer
}

function rememberDetails(data: NightRecommendation) {
  for (const place of data.places) {
    const detail: PlaceDetail = {}
    for (const field of DETAIL_FIELDS) {
      if (place[field] !== undefined) Object.assign(detail, { [field]: place[field] })
    }
    details.set(placeKey(place), detail)
  }
}

/** 소개를 채운 밤. 소개를 모르는 장소가 하나라도 있으면 null이다 */
function withDetails(entry: Entry): NightRecommendation | null {
  if (entry.merged) return entry.merged
  const places: NightPlace[] = []
  for (const place of entry.data.places) {
    const detail = details.get(placeKey(place))
    if (!detail) return null
    places.push({ ...place, ...detail })
  }
  entry.merged = { ...entry.data, places }
  return entry.merged
}

function fresh(key: string): Entry | null {
  const entry = entries.get(key)
  if (!entry) return null
  if (now() - entry.at > FRESH_MS) {
    entries.delete(key)
    return null
  }
  return entry
}

/**
 * 받은 밤을 넣는다. 오늘 밤은 날짜 없이도 날짜로도 부르므로 두 키에 다 둔다.
 */
function store(date: string | null, query: NightQuery, viewer: Viewer, data: NightRecommendation, full: boolean): Entry {
  if (full) rememberDetails(data)
  const entry: Entry = { data, at: now() }
  if (full) entry.merged = data
  entries.set(keyOf(date, query, viewer), entry)
  if (date === null) entries.set(keyOf(data.date, query, viewer), entry)
  return entry
}

/** 기억해 둔 밤. 없거나 오래됐거나 소개를 다 채우지 못하면 null이다 */
export function cachedNight(date: string | null, query: NightQuery, viewer: Viewer): NightRecommendation | null {
  switchViewer(viewer)
  const entry = fresh(keyOf(date, query, viewer))
  return entry ? withDetails(entry) : null
}

/**
 * 밤 하나를 돌려준다. 기억해 둔 것이 있으면 그것을, 미리 받는 중이면 그것을 기다려 쓰고, 소개를 채우지 못하면 소개까지 받는다.
 */
export async function loadNight(
  date: string | null,
  query: NightQuery,
  viewer: Viewer,
  fetcher: NightFetcher,
  signal?: AbortSignal,
): Promise<NightRecommendation> {
  const hit = cachedNight(date, query, viewer)
  if (hit) return hit

  const inFlight = pending.get(keyOf(date, query, viewer))
  if (inFlight) {
    try {
      const merged = withDetails(await inFlight)
      if (merged) return merged
    } catch {
      // 미리 받기가 멈췄거나 실패했다. 아래에서 직접 받는다
    }
    signal?.throwIfAborted()
  }

  const data = await fetcher(date, true, signal)
  store(date, query, viewer, data, true)
  return data
}

/**
 * 아직 받지 않은 밤들을 하나씩 미리 받는다. 서버를 한꺼번에 몰아붙이지 않도록 차례로 받고, 실패한 밤은 건너뛴다.
 * `signal`은 다음 밤으로 넘어가지 않게 할 뿐 받고 있는 요청은 끊지 않는다. 그 밤을 고른 화면이 이 요청을 기다리고 있을 수 있다.
 */
export async function prefetchNights(
  dates: readonly string[],
  query: NightQuery,
  viewer: Viewer,
  fetcher: NightFetcher,
  signal?: AbortSignal,
): Promise<void> {
  switchViewer(viewer)
  for (const date of dates) {
    if (signal?.aborted) return
    const key = keyOf(date, query, viewer)
    if (fresh(key) || pending.has(key)) continue
    const request = fetcher(date, false).then((data) => store(date, query, viewer, data, false))
    pending.set(key, request)
    try {
      await request
    } catch {
      // 미리 받지 못한 밤은 고를 때 받는다
    } finally {
      pending.delete(key)
    }
  }
}

/** 기억해 둔 밤을 모두 버린다. 내 장소가 바뀌어 후보가 달라졌을 때 쓴다 */
export function clearNights() {
  entries.clear()
  details.clear()
}

/** 테스트에서 시계를 바꾼다. 인자가 없으면 되돌린다 */
export function setNightClockForTest(clock?: () => number) {
  now = clock ?? (() => Date.now())
}

/** 테스트 사이에 상태를 비운다 */
export function resetNightCacheForTest() {
  clearNights()
  pending.clear()
  lastViewer = null
  setNightClockForTest()
}
