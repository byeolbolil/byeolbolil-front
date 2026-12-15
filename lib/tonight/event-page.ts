/**
 * 천문 현상 페이지(`/events/{id}`)와 현상 모음(`/events`). 서버가 다가오는 현상(`/recommendations/events`)을 받아 그린다.
 *
 * 유성우는 처음 별을 보러 나서는 가장 흔한 계기이고 그 주에 검색이 몰린다(백엔드 이슈 #52). 그래서 현상마다 검색으로 닿는
 * 주소를 두고, 언제 보는지와 달, 유성이 나오는 쪽이 뜨는 시각을 HTML에 그려 보낸다. 그 밤이 예보에 들어오면 맑을 곳을 순서대로,
 * 들어오지 않으면 하늘이 어두운 곳과 예보가 나오는 날을 적는다. 숫자는 모두 서버가 준 값이고 여기서 계산하지 않는다.
 *
 * 시각은 자리마다 수십 분 안에서 달라지므로 한 자리에서 본 값만 적는다. 그 자리는 달빛 달력이 장소를 모를 때 쓰는 남한
 * 가운데쯤(`KOREA_MIDDLE`)이다. 그 밤의 후보는 기본 기준(맑은 시간 3시간, 새벽 2시 전)으로 출발지 없이 매긴 순서다.
 */
import type { Metadata } from "next"
import { nightSummaryUrl, nightUrl, unwrapNight, unwrapNightSummary } from "./api"
import { buildNightView, emptyMessage } from "./facts"
import { koreanTime, moonPhaseName, moonTimesText } from "./moon"
import { getServerJson, SHARE_REVALIDATE_SECONDS, SITE_DESCRIPTION, SITE_NAME } from "./share-card"
import { spotPath } from "./share-url"
import { skyName } from "./sky"
import { eventPath, eventsUrl, KOREA_MIDDLE, unwrapEventList, zhrText, type SkySpan, type UpcomingEvent, type UpcomingEvents } from "./sky-events"
import type { Spot, SpotSky } from "./spot-page"
import { addDays, daysBetween, weekdayOf, windowText } from "./time"
import type { ClosedPlace, NightRecommendation, NightSummary, RecommendationLevel } from "./types"
import { joinParts } from "./place"
import { isWorthGoing, levelText } from "./wording"

/** 현상 목록과 그 밤의 추천을 다시 받지 않는 시간(초). 공유 카드와 같다. 예보는 6시간마다 새로 나온다 */
export const EVENT_REVALIDATE_SECONDS = SHARE_REVALIDATE_SECONDS

/** 예보가 닿는 밤의 수. 오늘 밤부터 7일이다(백엔드 docs/API.md "밤 추천", `withinForecast`) */
export const FORECAST_NIGHTS = 7

/** 그 밤 맑을 곳으로 보여 줄 수 */
export const EVENT_PLACES = 5
/** 예보가 닿지 않는 밤에 보여 줄 하늘이 어두운 곳의 수 */
export const DARK_SPOTS = 5

function hasFinal(word: string): boolean {
  const last = word.charCodeAt(word.length - 1)
  return last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 !== 0
}

/** 받침이 있으면 "은", 없으면 "는"을 붙인다 */
export function topic(word: string): string {
  return `${word}${hasFinal(word) ? "은" : "는"}`
}

/** 받침이 있으면 "이에요", 없으면 "예요"를 붙인다 */
export function copula(word: string): string {
  return `${word}${hasFinal(word) ? "이에요" : "예요"}`
}

/** 오늘 밤(`tonight`)과 해가 다르면 "2027년 "을 앞에 붙인다. 12월에 보는 1월의 현상이 지난 1월로 읽히지 않게 한다 */
function yearPrefix(night: string, tonight?: string): string {
  return tonight && tonight.slice(0, 4) !== night.slice(0, 4) ? `${night.slice(0, 4)}년 ` : ""
}

/** "1월 3일 일요일 밤부터 4일 새벽까지". 달이 바뀌면 뒤에도 달을 적는다 */
export function eventNightText(night: string, tonight?: string): string {
  const [, m, d] = night.split("-").map(Number)
  const [, nm, nd] = addDays(night, 1).split("-").map(Number)
  return `${yearPrefix(night, tonight)}${m}월 ${d}일 ${weekdayOf(night)} 밤부터 ${nm === m ? "" : `${nm}월 `}${nd}일 새벽까지`
}

/** "1월 3일 일요일 밤" */
export function eventNightShort(night: string, tonight?: string): string {
  const [, m, d] = night.split("-").map(Number)
  return `${yearPrefix(night, tonight)}${m}월 ${d}일 ${weekdayOf(night)} 밤`
}

/** 시각을 날짜와 함께. "1월 4일 낮 12시 25분" */
export function dayTimeText(iso: string): string {
  const [, m, d] = iso.slice(0, 10).split("-").map(Number)
  return `${m}월 ${d}일 ${koreanTime(iso)}`
}

function spanText(span: SkySpan): string {
  return `${koreanTime(span.start)} – ${koreanTime(span.end)}`
}

/** 페이지에 적는 사실 한 줄. 화면의 다른 칸처럼 이름표와 내용이다 */
export interface EventFact {
  title: string
  detail: string
}

/**
 * 현상의 사실들. 보는 밤은 제목 아래에 따로 적는다(`eventNightText`). 응답에 있는 값만 적는다. 자리를 보내 물은 응답이면 유성이 나오는 쪽(월식은 보이는 때)과 달이 들어간다.
 * ZHR은 화면의 다른 곳처럼 "이상적인 하늘에서"를 붙여 그대로 옮기고, 실제로 보일 수로 바꾸지 않는다(백엔드 docs/SCORING.md).
 */
export function eventFacts(item: UpcomingEvent): EventFact[] {
  const { event, moon } = item
  const facts: EventFact[] = []
  const meteor = event.type === "METEOR_SHOWER"
  facts.push({ title: meteor ? "가장 많이 떨어지는 때" : "가장 깊이 가려지는 때", detail: dayTimeText(event.peak) })
  if (event.visible) {
    const visible = event.visible
    if (meteor) {
      facts.push({
        title: "유성이 나오는 쪽",
        detail: visible.length > 0 ? `${spanText(visible[0])}에 떠 있어요` : "이날 밤에는 낮게 떠 있어요",
      })
    } else {
      facts.push({ title: "보이는 때", detail: visible.length > 0 ? spanText(visible[0]) : "달이 진 뒤라 안 보여요" })
    }
  }
  if (moon) {
    const times = moonTimesText(moon)
    facts.push({ title: "달", detail: `${copula(moonPhaseName(moon))}${times ? `. ${times}` : ""}` })
  }
  if (meteor && event.visible && event.visible.length > 0 && event.moonless) {
    const moonless = event.moonless
    const visible = event.visible
    const same =
      moonless.length === visible.length && moonless.every((span, index) => span.start === visible[index].start && span.end === visible[index].end)
    facts.push({
      title: "달 없이 보는 때",
      detail: moonless.length === 0 ? "유성이 나오는 쪽이 떠 있는 동안 달도 떠 있어요" : same ? "유성이 나오는 쪽이 떠 있는 동안 달이 없어요" : spanText(moonless[0]),
    })
  }
  if (event.zhr !== undefined) facts.push({ title: "한 시간에 떨어지는 수", detail: zhrText(event.zhr) })
  return facts
}

/** 예보가 그 밤까지 닿기 시작하는 날. 오늘 밤부터 7일 안에 들어오는 첫날이다 */
export function forecastFrom(night: string): string {
  return addDays(night, -(FORECAST_NIGHTS - 1))
}

/** `2027-quadrantids`의 해와 이름 부분. 모양이 다르면 null */
export function eventIdParts(id: string): { year: number; slug: string } | null {
  const match = /^(\d{4})-([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(id)
  return match ? { year: Number(match[1]), slug: match[2] } : null
}

export type EventLookup =
  | { kind: "upcoming"; item: UpcomingEvent }
  /** 이미 지난 현상. 같은 이름의 다음 현상이 목록에 있으면 `next`다 */
  | { kind: "past"; next: UpcomingEvent | null }
  | { kind: "unknown" }

/**
 * 주소의 현상을 다가오는 목록에서 찾는다. 서버는 지난 현상을 주지 않으므로, 목록에 없는 주소는 모양으로 가른다.
 * 해가 오늘 밤의 해와 같거나 앞서면 지난 현상으로 보고, 같은 이름(`geminids`)의 다음 현상이 있으면 그리로 잇는다.
 * 모양이 다르거나 아직 오지 않은 해의 주소는 없는 현상이다.
 */
export function lookupEvent(list: UpcomingEvents, id: string): EventLookup {
  const item = list.events.find((event) => event.event.id === id)
  if (item) return { kind: "upcoming", item }
  const parts = eventIdParts(id)
  const tonightYear = Number(list.startDate.slice(0, 4))
  if (!parts || !Number.isFinite(tonightYear) || parts.year > tonightYear) return { kind: "unknown" }
  const next = list.events.find((event) => eventIdParts(event.event.id)?.slug === parts.slug) ?? null
  return { kind: "past", next }
}

/** 페이지의 장소 한 줄 */
export interface EventPlaceRow {
  href: string
  name: string
  sub: string
  level?: RecommendationLevel
}

export type EventAction =
  /** 그 밤이 예보에 들어왔다. 맑을 곳을 순서대로. 없으면 `empty`에 그 밤의 사정을 적는다 */
  | { kind: "forecast"; rows: EventPlaceRow[]; empty: { title: string; detail: string } | null; appHref: string | null }
  /** 예보가 아직 닿지 않는다. 하늘이 어두운 곳과 예보가 나오는 날 */
  | { kind: "dark"; rows: EventPlaceRow[]; forecastFrom: string | null }
  /** 그 밤의 추천이나 명소를 불러오지 못했다 */
  | { kind: "missing" }

/** 그 밤의 추천에서 맑을 곳. 가볼 만한 곳(별 둘 이상)만 순서대로 올리고, 없으면 첫 화면이 쓰는 그 밤의 사정을 적는다 */
export function forecastAction(night: string, recommendation: NightRecommendation | null, limit = EVENT_PLACES): EventAction {
  if (!recommendation || recommendation.date !== night) return { kind: "missing" }
  const view = buildNightView(recommendation)
  const rows = recommendation.places
    .filter((place) => isWorthGoing(place.level))
    .filter((place) => place.spotId !== undefined)
    .slice(0, limit)
    .map((place) => ({
      href: spotPath(place.spotId as number, night),
      name: place.name,
      sub: place.bestWindow ? `${windowText(place.bestWindow)}에 맑아요` : levelText(place.level),
      level: place.level,
    }))
  const first = recommendation.places.find((place) => place.spotId !== undefined)
  return {
    kind: "forecast",
    rows,
    empty: rows.length === 0 && view.empty ? emptyMessage(view.empty, null) : null,
    appHref: first?.spotId !== undefined ? spotPath(first.spotId, night) : null,
  }
}

/** "어두운 하늘 상위 3%". 목록 줄의 국내 순위와 같은 말이다(`rankShort`) */
function rankText(rank: number | undefined): string | null {
  return rank === undefined ? null : `어두운 하늘 상위 ${rank}%`
}

/**
 * 예보가 닿지 않는 밤에 보여 줄 하늘이 어두운 열린 관측지. 하늘 밝기가 낮은 순서이고, 하늘 밝기를 모르는 곳은 뺀다.
 * 주소는 날짜 없는 명소 주소(오늘 밤)다. 그 밤은 아직 예보가 없어 그 밤의 주소를 열어도 앱이 오늘 밤을 연다.
 * `closed`는 오늘 밤의 추천이 준 길이 막힌 명소(`closedPlaces`)이고, 그 밤에도 막혀 있을 곳을 뺀다. 오늘 밤 뒤에 시작하는
 * 통제는 알 수 없다.
 */
export function darkAction(
  item: Pick<UpcomingEvent, "night">,
  startDate: string,
  spots: readonly Spot[] | null,
  skies: ReadonlyMap<number, SpotSky | undefined> | null,
  closed: ReadonlyArray<Pick<ClosedPlace, "spotId" | "closedFrom" | "closedUntil">> = [],
  limit = DARK_SPOTS,
): EventAction {
  if (!spots || !skies) return { kind: "missing" }
  // 오늘 밤 길이 막힌 명소 가운데 그 밤에도 막혀 있을 곳은 뺀다. 겨울 통제는 몇 달씩이라 1월 초의 유성우 밤과 겹친다
  const closedThen = new Set(closed.filter((place) => place.closedFrom <= item.night && item.night <= place.closedUntil).map((place) => place.spotId))
  const rows = spots
    .filter((spot) => spot.kind === "OPEN_SITE" && !closedThen.has(spot.id) && skies.get(spot.id)?.skyBrightness !== undefined)
    .sort((a, b) => (skies.get(a.id)?.skyBrightness ?? 0) - (skies.get(b.id)?.skyBrightness ?? 0) || a.id - b.id)
    .slice(0, limit)
    .map((spot) => {
      const sky = skies.get(spot.id)
      return { href: spotPath(spot.id, null), name: spot.title, sub: joinParts([skyName(sky?.skyClass), rankText(sky?.skyRank)]) }
    })
  if (rows.length === 0) return { kind: "missing" }
  const from = forecastFrom(item.night)
  return { kind: "dark", rows, forecastFrom: daysBetween(startDate, from) > 0 ? from : null }
}

/** "1월 3일" */
export function monthDay(date: string): string {
  const [, m, d] = date.split("-").map(Number)
  return `${m}월 ${d}일`
}

/** 현상 페이지의 제목. 사람들이 찾는 말("사분의자리 유성우 2027")에 맞춘다 */
export function eventTitle(item: UpcomingEvent): string {
  return `${item.event.name} ${item.night.slice(0, 4)}: 언제 어디서 볼까 | ${SITE_NAME}`
}

/** 이 길이를 넘으면 뒤 문장을 붙이지 않는다. 검색 결과에는 앞의 80자 안팎만 보인다 */
const DESCRIPTION_MAX = 160

/** 현상 페이지의 설명. 본문에 있는 말로 만든다 */
export function eventDescription(item: UpcomingEvent): string {
  const { event } = item
  const sentences = [`${topic(event.name)} ${eventNightText(item.night)} 봐요`]
  const visible = event.visible?.[0]
  if (event.type === "METEOR_SHOWER" && visible) sentences.push(`유성이 나오는 쪽은 ${koreanTime(visible.start)}에 떠요`)
  if (item.moon) sentences.push(`달은 ${copula(moonPhaseName(item.moon))}`)
  if (event.zhr !== undefined) sentences.push(copula(zhrText(event.zhr)))
  sentences.push(item.withinForecast ? "그날 밤 맑을 곳을 순서대로 알려 드려요" : "예보가 나오면 그날 밤 맑을 곳을 순서대로 알려 드려요")
  let description = ""
  for (const sentence of sentences) {
    const next = description ? `${description} ${sentence}.` : `${sentence}.`
    if (next.length > DESCRIPTION_MAX) break
    description = next
  }
  return description
}

/** 현상 페이지의 제목, 설명, 대표 주소, 미리보기 카드 */
export function eventPageMetadata(id: string, lookup: EventLookup | null): Metadata {
  const canonical = { canonical: eventPath(id) }
  if (!lookup || lookup.kind !== "upcoming") {
    // 지난 현상과 불러오지 못한 때는 색인하지 않는다. 지난 현상의 주소가 검색에 남지 않게 하려는 것이다
    const title = lookup?.kind === "past" ? `지난 천문 현상 | ${SITE_NAME}` : `천문 현상 | ${SITE_NAME}`
    return { title, description: SITE_DESCRIPTION, alternates: canonical, robots: { index: false } }
  }
  const title = eventTitle(lookup.item)
  const ogTitle = title.replace(` | ${SITE_NAME}`, "")
  const description = eventDescription(lookup.item)
  const images = [{ url: `/og${eventPath(id)}`, width: 1200, height: 630, alt: ogTitle, type: "image/png" }]
  return {
    title,
    description,
    alternates: canonical,
    openGraph: { title: ogTitle, description, url: eventPath(id), siteName: SITE_NAME, type: "website", locale: "ko_KR", images },
    twitter: { card: "summary_large_image", title: ogTitle, description, images },
  }
}

/** 현상 모음의 한 줄 */
export interface EventListItem {
  href: string
  name: string
  sub: string
}

export function eventListItems(list: UpcomingEvents | null): EventListItem[] {
  return (list?.events ?? []).map((item) => ({
    href: eventPath(item.event.id),
    name: item.event.name,
    sub: joinParts([eventNightShort(item.night, list?.startDate), item.event.zhr !== undefined ? zhrText(item.event.zhr) : null]),
  }))
}

/** 현상 모음(`/events`)의 제목과 설명. 다가오는 현상 셋까지 이름과 밤을 적는다 */
export function eventsIndexMeta(list: UpcomingEvents | null): { title: string; description: string } {
  const title = `유성우와 월식 일정: 언제 어디서 볼까 | ${SITE_NAME}`
  const events = list?.events ?? []
  if (events.length === 0) return { title, description: "다가오는 유성우와 월식을 언제 어디서 보면 좋은지 알려 드려요." }
  const named = events
    .slice(0, 3)
    .map((item) => `${topic(item.event.name)} ${monthDay(item.night)} 밤`)
    .join(", ")
  return { title, description: `${copula(named)}. 언제 어디서 보면 좋은지 알려 드려요.` }
}

/** 다가오는 현상을 남한 가운데쯤에서 본 값으로 받는다. 받지 못하면 null */
export async function loadEventList(): Promise<UpcomingEvents | null> {
  try {
    return unwrapEventList(await getServerJson(eventsUrl({ lat: KOREA_MIDDLE.lat, lon: KOREA_MIDDLE.lon }), EVENT_REVALIDATE_SECONDS))
  } catch {
    return null
  }
}

/**
 * 하룻밤의 추천을 기본 기준으로, 출발지 없이 받는다. 명소 소개는 빼고 받는다(`detail=false`, 응답이 3분의 1로 준다).
 * 받지 못하면 null
 */
export async function loadNight(date: string): Promise<NightRecommendation | null> {
  try {
    return unwrapNight(await getServerJson(nightUrl(date, {}, false), EVENT_REVALIDATE_SECONDS, 10_000))
  } catch {
    return null
  }
}

/** 일곱 밤마다 가장 좋은 등급을 기본 기준으로, 출발지 없이 받는다. 받지 못하면 null */
export async function loadNightSummary(): Promise<NightSummary | null> {
  try {
    return unwrapNightSummary(await getServerJson(nightSummaryUrl({}), EVENT_REVALIDATE_SECONDS, 10_000))
  } catch {
    return null
  }
}
