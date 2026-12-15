/**
 * 검색 로봇이 읽는 명소 페이지(`/s/{명소 ID}`)와 명소 모음(`/spots`), 사이트맵에 넣는 값.
 *
 * 명소 페이지는 서버에서 그 명소의 이번 주(`/week?spotId=`)와 명소 목록(`/spots`)을 받아, 처음 열 밤의 장소 화면을
 * HTML에 그린다. 브라우저의 앱은 같은 장소 화면을 그대로 이어받는다(`TonightApp`의 `initial`). 검색 로봇에게만 보이는
 * 글은 두지 않는다. 서버는 기본 기준(맑은 시간 3시간, 새벽 2시 전)으로 매기고, 기준을 바꾼 사람의 화면은 앱이 다시 받아
 * 고친다. 백엔드 저장소 docs/decisions.md 2026-12-15 "기능보다 찾아오는 길을 먼저 만든다"와 이슈 #49에 있다.
 */
import type { Metadata, MetadataRoute } from "next"
import { GUIDE_INDEX_PATH, GUIDES, guidePath } from "@/lib/guides/content"
import { knownTags } from "./clean"
import { joinParts, provinceOf, regionOf } from "./place"
import { getServerJson, loadSpotWeek, shareCardOf, shareMeta, SITE_DESCRIPTION, SITE_NAME, type ShareCard } from "./share-card"
import { spotPath, type Entry } from "./share-url"
import { eventPath } from "./sky-events"
import { skyName, skyRankText } from "./sky"
import { nightDates } from "./time"
import type { NightPlace, SkyClass, SpotTag } from "./types"
import { entryDateOf, entryPlaceOf, type WeekOutlook } from "./week"

/** 명소 목록과 하늘 밝기를 다시 받지 않는 시간(초). 명소는 배포할 때나 바뀌고, 하늘 밝기는 고정된 자료다 */
export const SPOTS_REVALIDATE_SECONDS = 86_400

/** 명소 목록(`GET /api/v1/spots`)의 한 곳. 소개 칸의 값은 `PlaceAbout`가 걸러 읽으므로 응답의 값을 그대로 둔다 */
export interface Spot {
  id: number
  title: string
  kind: "OPEN_SITE" | "FACILITY"
  address: string
  viewpoint?: string
  latitude: number
  longitude: number
  description?: string
  guide?: string
  caution?: string
  links?: unknown
  points?: unknown
  videos?: unknown
  amenities?: unknown
  tags: SpotTag[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined
}

/** 공통 응답 봉투에서 명소 목록을 꺼낸다. 이름, 좌표, 종류가 없는 항목은 버린다 */
export function unwrapSpots(body: unknown): Spot[] {
  if (!isRecord(body) || body.success !== true || !Array.isArray(body.data)) {
    throw new Error("명소 응답의 형식이 올바르지 않습니다.")
  }
  const spots: Spot[] = []
  for (const item of body.data) {
    if (!isRecord(item) || !isFiniteNumber(item.id)) continue
    const title = text(item.title)
    if (!title || !isFiniteNumber(item.latitude) || !isFiniteNumber(item.longitude)) continue
    if (item.kind !== "OPEN_SITE" && item.kind !== "FACILITY") continue
    spots.push({
      id: item.id,
      title,
      kind: item.kind,
      address: text(item.address) ?? "",
      viewpoint: text(item.viewpoint),
      latitude: item.latitude,
      longitude: item.longitude,
      description: text(item.description),
      guide: text(item.guide),
      caution: text(item.caution),
      links: item.links,
      points: item.points,
      videos: item.videos,
      amenities: item.amenities,
      tags: knownTags(item.tags),
    })
  }
  return spots
}

/** 장소 소개에 쓰는 값. 이번 주 응답에는 없어서 명소 목록에서 채운다 */
type About = Pick<NightPlace, "viewpoint" | "description" | "guide" | "caution" | "links" | "points" | "videos" | "amenities" | "tags">

/** 명소 목록의 한 곳에서 장소 소개의 값만 꺼낸다 */
export function aboutOf(spot: Spot): About {
  return {
    viewpoint: spot.viewpoint,
    description: spot.description,
    guide: spot.guide,
    caution: spot.caution,
    links: spot.links as About["links"],
    points: spot.points as About["points"],
    videos: spot.videos as About["videos"],
    amenities: spot.amenities as About["amenities"],
    tags: spot.tags,
  }
}

/** 장소에 없는 소개 값을 채운다. 이미 있는 값은 그대로 둔다 */
export function withAbout(place: NightPlace, about: Partial<About> | null): NightPlace {
  if (!about) return place
  const filled: NightPlace = { ...place }
  for (const key of Object.keys(about) as Array<keyof About>) {
    if (filled[key] === undefined && about[key] !== undefined) Object.assign(filled, { [key]: about[key] })
  }
  return filled
}

/** 주소로 연 명소의 첫 장소 화면. 서버가 그리고 앱이 그대로 이어받는다 */
export interface EntryPreview {
  place: NightPlace
  /** 처음 보여 줄 밤 */
  date: string
  /** 오늘 밤부터 7일 */
  dates: string[]
}

/**
 * 주소의 날짜로 처음 열 장소 화면. 앱이 주소로 들어와 고르는 밤과 같다(`entryDateOf`).
 * 그 밤의 평가가 없으면(겨울 통제, 예보를 받지 못한 곳) null이다. 그때 앱은 장소 화면을 열지 않는다.
 */
export function entryPreviewOf(date: string | null, outlook: WeekOutlook | null, spot: Spot | null): EntryPreview | null {
  const place = outlook?.places[0]
  if (!outlook || !place) return null
  const shownDate = entryDateOf(date, outlook, place)
  const night = place.nights.find((item) => item.date === shownDate)
  const name = place.name ?? spot?.title
  if (!night || !name) return null
  return {
    place: withAbout(entryPlaceOf(place, night, name), spot ? aboutOf(spot) : null),
    date: shownDate,
    dates: nightDates(outlook.startDate),
  }
}

/** 날짜 없는 명소 주소의 제목. 사람들이 찾는 말("안반데기 별")에 맞춘다 */
export function spotSearchTitle(name: string): string {
  return `${name} 별 보기: 오늘 밤 날씨와 추천 시간 | ${SITE_NAME}`
}

/** 이 길이를 넘으면 명소 소개를 설명에 붙이지 않는다. 검색 결과에는 앞의 80자 안팎만 보인다 */
const DESCRIPTION_MAX = 160

/**
 * 날짜 없는 명소 주소의 설명. 지역과 차를 대는 곳, 오늘 밤의 등급과 맑은 시간, 하늘 밝기를 차례로 적고
 * 자리가 남으면 명소 소개를 붙인다. 모두 화면에 있는 말이다.
 */
export function spotSearchDescription(input: {
  address?: string
  viewpoint?: string
  skyClass?: SkyClass
  skyRank?: number
  card: Pick<ShareCard, "levelText" | "window" | "closed"> | null
  description?: string
}): string {
  const sentences: string[] = []
  const head = joinParts([regionOf(input.address), input.viewpoint])
  if (head) sentences.push(head)
  if (input.card?.closed) sentences.push("오늘 밤은 길이 막혀 있어요")
  else if (input.card?.levelText) {
    sentences.push(`오늘 밤은 ${input.card.levelText}`)
    if (input.card.window) sentences.push(`${input.card.window}에 맑아요`)
  }
  if (input.skyRank !== undefined) sentences.push(skyRankText(input.skyRank))
  else if (input.skyClass) sentences.push(`${skyName(input.skyClass)}이에요`)
  const base = sentences.map((sentence) => `${sentence}.`).join(" ")
  const description = input.description?.trim()
  if (!description) return base
  const joined = base ? `${base} ${description}` : description
  return joined.length <= DESCRIPTION_MAX ? joined : base
}

/** 명소 페이지의 구조화 데이터(schema.org `Place`). 받은 값만 넣는다 */
export function spotJsonLd(
  place: { name: string; latitude: number; longitude: number; address?: string; description?: string },
  url: string,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Place",
    name: place.name,
    url,
    geo: { "@type": "GeoCoordinates", latitude: place.latitude, longitude: place.longitude },
    ...(place.address ? { address: place.address } : {}),
    ...(place.description ? { description: place.description } : {}),
  }
}

/** `<script type="application/ld+json">`에 넣는 글. 명소 소개에 `</script>`가 들어 있어도 스크립트가 닫히지 않게 한다 */
export function jsonLdText(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c")
}

/**
 * 사이트맵. 첫 화면, 명소 모음, 천문 현상 모음, 이번 주말, 별 보기 안내와 안내마다의 페이지, 다가오는 현상마다의 페이지,
 * 열린 관측지마다의 날짜 없는 명소 주소다.
 * 명소나 현상을 받지 못했으면 그 주소들만 빠진다.
 */
export function sitemapEntries(
  siteUrl: string,
  spots: readonly Spot[] | null,
  eventIds: readonly string[] | null = null,
): MetadataRoute.Sitemap {
  const open = (spots ?? []).filter((spot) => spot.kind === "OPEN_SITE").sort((a, b) => a.id - b.id)
  return [
    { url: `${siteUrl}/` },
    { url: `${siteUrl}/spots` },
    { url: `${siteUrl}/events` },
    { url: `${siteUrl}/weekend` },
    { url: `${siteUrl}${GUIDE_INDEX_PATH}` },
    ...GUIDES.map((guide) => ({ url: `${siteUrl}${guidePath(guide.slug)}` })),
    ...(eventIds ?? []).map((id) => ({ url: `${siteUrl}${eventPath(id)}` })),
    ...open.map((spot) => ({ url: `${siteUrl}/s/${spot.id}` })),
  ]
}

/** 시도를 나열하는 순서. 수도권, 강원, 충청, 호남, 영남, 제주 순이다 */
const PROVINCE_ORDER = ["서울", "인천", "경기", "강원", "대전", "세종", "충북", "충남", "광주", "전북", "전남", "대구", "울산", "부산", "경북", "경남", "제주"]
/** 시도를 알 수 없는 주소의 묶음 이름 */
const OTHER_PROVINCE = "그 밖"

export interface SpotListItem {
  id: number
  title: string
  /** "멍에전망대 주차장 · 은하수가 보이는 하늘". 명소 이름이 이미 시군구로 시작해서 지역은 적지 않는다 */
  sub: string
}

export interface SpotGroup {
  province: string
  spots: SpotListItem[]
}

/** 열린 관측지를 시도별로 묶는다. 묶음 안에서는 이름순이다. 하늘 밝기를 모르는 곳은 그 말을 빼고 적는다 */
export function spotGroups(spots: readonly Spot[], skies: ReadonlyMap<number, SkyClass | undefined>): SpotGroup[] {
  const groups = new Map<string, SpotListItem[]>()
  for (const spot of spots) {
    if (spot.kind !== "OPEN_SITE") continue
    const province = provinceOf(spot.address) ?? OTHER_PROVINCE
    const skyClass = skies.get(spot.id)
    const item: SpotListItem = {
      id: spot.id,
      title: spot.title,
      sub: joinParts([spot.viewpoint, skyClass ? skyName(skyClass) : null]),
    }
    groups.set(province, [...(groups.get(province) ?? []), item])
  }
  const rank = (province: string) => {
    const index = PROVINCE_ORDER.indexOf(province)
    return index < 0 ? PROVINCE_ORDER.length : index
  }
  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([province, items]) => ({ province, spots: items.sort((a, b) => a.title.localeCompare(b.title, "ko")) }))
}

/** 명소 목록을 서버에서 받는다. 받지 못하면 null이다 */
export async function loadSpots(): Promise<Spot[] | null> {
  try {
    return unwrapSpots(await getServerJson("/api/v1/spots", SPOTS_REVALIDATE_SECONDS, 10_000))
  } catch {
    return null
  }
}

/** 한 번에 묻는 하늘 밝기 요청의 수. 명소가 백 곳이 넘어 한꺼번에 보내지 않는다 */
const SKY_CONCURRENCY = 8

/** 한 명소의 하늘 밝기(`GET /recommendations/sky`). 모르는 값은 빠진다 */
export interface SpotSky {
  skyClass?: SkyClass
  skyRank?: number
  skyBrightness?: number
}

/** 명소마다의 하늘 밝기. 받지 못한 곳은 값이 없다 */
export async function loadSkies(spots: readonly Spot[]): Promise<Map<number, SpotSky | undefined>> {
  const result = new Map<number, SpotSky | undefined>()
  const queue = [...spots]
  const worker = async () => {
    for (let spot = queue.shift(); spot; spot = queue.shift()) {
      const path = `/api/v1/recommendations/sky?lat=${spot.latitude.toFixed(5)}&lon=${spot.longitude.toFixed(5)}`
      try {
        const body = await getServerJson(path, SPOTS_REVALIDATE_SECONDS)
        const data = isRecord(body) && isRecord(body.data) ? body.data : {}
        result.set(spot.id, {
          ...(typeof data.skyClass === "string" ? { skyClass: data.skyClass as SkyClass } : {}),
          ...(isFiniteNumber(data.skyRank) ? { skyRank: data.skyRank } : {}),
          ...(isFiniteNumber(data.skyBrightness) ? { skyBrightness: data.skyBrightness } : {}),
        })
      } catch {
        result.set(spot.id, undefined)
      }
    }
  }
  await Promise.all(Array.from({ length: SKY_CONCURRENCY }, worker))
  return result
}

/** 명소마다의 하늘 밝기 등급. 받지 못한 곳은 값이 없다 */
export async function loadSkyClasses(spots: readonly Spot[]): Promise<Map<number, SkyClass | undefined>> {
  const skies = await loadSkies(spots)
  return new Map([...skies.entries()].map(([id, sky]) => [id, sky?.skyClass]))
}

/** 명소 페이지 하나에 필요한 값. 제목과 본문이 함께 쓴다 */
export interface SpotPageData {
  /** 명소 목록에서 찾은 그 명소. 목록을 받지 못했거나 없는 명소면 null이다 */
  spot: Spot | null
  /** 명소 목록을 받았는데 그 명소가 없다. 없는 명소이거나 목록에서 뺀 명소다 */
  missing: boolean
  outlook: WeekOutlook | null
  /** 메신저 카드와 날짜가 붙은 주소의 제목에 쓰는 값 */
  card: ShareCard
  preview: EntryPreview | null
}

export async function loadSpotPage(entry: Extract<Entry, { kind: "spot" }>, now: Date = new Date()): Promise<SpotPageData> {
  const [spots, outlook] = await Promise.all([loadSpots(), loadSpotWeek(entry.spotId)])
  const spot = spots?.find((item) => item.id === entry.spotId) ?? null
  return {
    spot,
    missing: spots !== null && spot === null,
    outlook,
    // 날짜가 붙은 주소의 제목과 카드는 예전과 같게 둔다(`loadShareCard`와 같은 값)
    card: shareCardOf(entry, outlook, null, now),
    preview: entryPreviewOf(entry.date, outlook, spot),
  }
}

/**
 * 명소 페이지의 제목, 설명, 미리보기 카드, 대표 주소.
 *
 * 날짜가 붙은 주소(`/s/{id}/{날짜}`)는 메신저에 붙이는 공유 주소라 제목과 카드를 예전 그대로 두고, 대표 주소만 날짜 없는
 * 주소로 적는다. 지난 밤의 페이지가 검색에 남지 않게 하려는 것이다. 날짜 없는 주소는 검색에 걸리는 페이지라 사람들이 찾는
 * 말로 제목을 짓는다. 명소 목록을 받았는데 없는 명소면 색인하지 않는다.
 */
export function spotPageMetadata(
  spotId: number,
  dated: boolean,
  data: Pick<SpotPageData, "spot" | "missing" | "outlook" | "card">,
  imagePath: string,
): Metadata {
  const canonical = { canonical: spotPath(spotId, null) }
  const noindex = data.missing && !data.outlook ? { robots: { index: false } } : {}
  const place = data.outlook?.places[0]
  const name = place?.name ?? data.spot?.title
  const shared = shareMeta(data.card)
  const { title, description, ogTitle } =
    dated || !name
      ? { ...shared, ogTitle: shared.title }
      : {
          title: spotSearchTitle(name),
          description: spotSearchDescription({
            address: place?.address ?? data.spot?.address,
            viewpoint: data.spot?.viewpoint,
            skyClass: place?.skyClass,
            skyRank: place?.skyRank,
            card: data.card,
            description: data.spot?.description,
          }) || SITE_DESCRIPTION,
          ogTitle: `${name} 별 보기: 오늘 밤 날씨와 추천 시간`,
        }
  const images = [{ url: imagePath, width: 1200, height: 630, alt: ogTitle, type: "image/png" }]
  return {
    title,
    description,
    alternates: canonical,
    ...noindex,
    openGraph: { title: ogTitle, description, siteName: SITE_NAME, type: "website", locale: "ko_KR", images },
    twitter: { card: "summary_large_image", title: ogTitle, description, images },
  }
}

/** 명소 모음(`/spots`)의 제목과 설명. 명소가 많은 시도 셋을 앞에 적는다 */
export function spotsIndexMeta(groups: readonly SpotGroup[]): { title: string; description: string } {
  const total = groups.reduce((sum, group) => sum + group.spots.length, 0)
  if (total === 0) return { title: `지역별 별 보기 명소 | ${SITE_NAME}`, description: SITE_DESCRIPTION }
  const leading = [...groups]
    .filter((group) => group.province !== OTHER_PROVINCE)
    .sort((a, b) => b.spots.length - a.spots.length)
    .slice(0, 3)
    .map((group) => group.province)
  const where = leading.length > 0 ? `${leading.join(", ")} 등 전국` : "전국"
  return {
    title: `지역별 별 보기 명소 ${total}곳 | ${SITE_NAME}`,
    description: `${where} ${total}곳의 별 보기 명소를 지역별로 모았어요. 명소마다 오늘 밤 날씨와 추천 시간을 알려 드려요.`,
  }
}
