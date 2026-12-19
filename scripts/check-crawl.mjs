/**
 * 검색 로봇의 눈으로 사이트를 받아 본다(`pnpm crawl`). 스크립트를 돌리지 않는 네이버 로봇(Yeti)처럼 HTML만 받는다.
 *
 * - `/robots.txt`, `/sitemap.xml`, `/spots`가 200으로 열리는지, 사이트맵에 `/events`와 `/weekend`가 있는지
 * - `/events`, 그 첫 현상 페이지, `/weekend`가 200이고 대표 주소가 있는지, 현상 페이지의 `<script>` 밖 글에 현상 이름이 있는지
 * - `/guide`와 안내마다의 페이지가 200이고, `<script>` 밖의 h1이 그 안내의 h1이며, 대표 주소가 있고, 사이트맵에 실렸는지
 * - 사이트맵의 앞 10개 주소가 모두 200인지
 * - 명소 페이지 둘의 HTML에서 `<script>` 밖의 글에 명소 이름과 그 밤의 등급이 있는지, 대표 주소(canonical)가 있는지
 *
 * 하나라도 어긋나면 0이 아닌 코드로 끝난다. 사이트맵의 주소는 운영 주소로 적혀 있어서 `--base`의 주소로 바꿔 받는다.
 *
 *   node scripts/check-crawl.mjs --base http://localhost:3000
 *   node scripts/check-crawl.mjs --base https://www.byeolbolil.com --spot 1,19
 *
 * `--spot`을 주지 않으면 사이트맵의 명소 주소를 앞에서부터 받아 본문이 있는 두 곳을 찾는다. 겨울 통제로 그 밤의 평가가
 * 없는 명소는 장소 화면이 열리지 않아 본문이 없으므로 건너뛰고 따로 적는다. `--spot`으로 고른 곳은 모두 통과해야 한다.
 */

const USER_AGENT = "Mozilla/5.0 (compatible; Yeti/1.1; +https://naver.me/spd)"
/** 장소 화면의 등급 문구(`lib/tonight/wording.ts`의 LEVEL_TEXT) */
const LEVEL_TEXTS = ["별 보기 아주 좋아요", "별 보기 좋아요", "별 보기 아쉬워요", "별 보기 어려워요"]
const SITEMAP_SAMPLE = 10
/** 별 보기 안내의 주소와 h1(`lib/guides/content.ts`의 GUIDE_INDEX와 GUIDES). 안내를 더하면 여기에도 더한다 */
const GUIDE_PAGES = [
  ["/guide", "별 보기 안내"],
  ["/guide/first-night", "처음 별 보러 간다면"],
  ["/guide/when-to-go", "별 보기 좋은 날 고르는 법"],
  ["/guide/phone-photo", "스마트폰으로 별 사진 찍는 법"],
  ["/guide/galaxy", "갤럭시로 별 사진 찍는 법"],
  ["/guide/iphone", "아이폰으로 별 사진 찍는 법"],
  ["/guide/ai", "AI에게 별 보러 갈 곳 물어보기"],
]
const SPOT_PAGES = 2
/** 본문이 있는 명소를 찾느라 받아 보는 명소 주소의 수 */
const SPOT_TRIES = 10

function argument(name) {
  const index = process.argv.indexOf(`--${name}`)
  return index >= 0 ? process.argv[index + 1] : undefined
}

const base = (argument("base") ?? "http://localhost:3000").replace(/\/$/, "")
const chosen = argument("spot")
  ?.split(",")
  .map((id) => id.trim())
  .filter(Boolean)

const failures = []
const fail = (message) => {
  failures.push(message)
  console.log(`  실패: ${message}`)
}

async function get(path) {
  const started = Date.now()
  const response = await fetch(`${base}${path}`, { headers: { "User-Agent": USER_AGENT }, redirect: "manual", signal: AbortSignal.timeout(60_000) })
  const body = await response.text()
  console.log(`${response.status} ${path} (${Date.now() - started}ms)`)
  return { status: response.status, body }
}

function decode(text) {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
}

/** `<head>`와 `<script>`, `<style>`을 뺀 본문의 글 */
function visibleText(html) {
  const body = html.replace(/^[\s\S]*?<body[^>]*>/i, "")
  return decode(
    body
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim()
}

function canonicalOf(html) {
  return /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1] ?? null
}

/** 명소 이름. 구조화 데이터의 `name`이 있으면 그것이고, 없으면 제목의 앞부분이다 */
function spotNameOf(html) {
  const ld = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)
  if (ld) {
    try {
      const name = JSON.parse(ld[1]).name
      if (typeof name === "string" && name) return name
    } catch {
      // 아래의 제목으로 찾는다
    }
  }
  const title = /<title>([^<]*)<\/title>/.exec(html)?.[1]
  return title ? decode(title).split(/ 별 보기:| · /)[0].trim() : null
}

/** 명소 페이지 하나를 본다. 본문이 없으면 그 까닭을 돌려주고, 나머지 문제는 실패로 적는다 */
async function checkSpot(path) {
  const { status, body } = await get(path)
  if (status !== 200) return { ok: false, fatal: `${path} 응답이 ${status}예요` }
  const canonical = canonicalOf(body)
  if (!canonical) return { ok: false, fatal: `${path}에 대표 주소(canonical)가 없어요` }
  const name = spotNameOf(body)
  if (!name) return { ok: false, fatal: `${path}에서 명소 이름을 찾지 못했어요` }
  const text = visibleText(body)
  if (!text.includes(name)) return { ok: false, reason: `본문에 명소 이름("${name}")이 없어요` }
  const level = LEVEL_TEXTS.find((label) => text.includes(label))
  if (!level) return { ok: false, reason: `본문에 등급 문구가 없어요("${name}")` }
  console.log(`  ${name}: "${level}", 대표 주소 ${canonical}, 본문 ${text.length}자`)
  return { ok: true }
}

console.log(`검색 로봇(Yeti)으로 ${base}를 받아 봐요.\n`)

const robots = await get("/robots.txt")
if (robots.status !== 200) fail(`/robots.txt 응답이 ${robots.status}예요`)
else if (!/^Sitemap:/m.test(robots.body)) fail("/robots.txt에 사이트맵 주소가 없어요")

const sitemap = await get("/sitemap.xml")
const urls = sitemap.status === 200 ? [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => decode(match[1])) : []
if (sitemap.status !== 200) fail(`/sitemap.xml 응답이 ${sitemap.status}예요`)
else if (!urls.some((url) => /\/s\/\d+$/.test(url))) fail("사이트맵에 명소 주소가 없어요")
const paths = urls.map((url) => new URL(url).pathname)
console.log(`  사이트맵 주소 ${urls.length}개`)

const spotsPage = await get("/spots")
if (spotsPage.status !== 200) fail(`/spots 응답이 ${spotsPage.status}예요`)
else {
  const links = new Set([...spotsPage.body.matchAll(/href="(\/s\/\d+)"/g)].map((match) => match[1]))
  if (links.size === 0) fail("/spots에 명소 링크가 없어요")
  if (!canonicalOf(spotsPage.body)) fail("/spots에 대표 주소(canonical)가 없어요")
  console.log(`  명소 링크 ${links.size}개`)
}

if (sitemap.status === 200) {
  for (const path of ["/events", "/weekend"]) if (!paths.includes(path)) fail(`사이트맵에 ${path}가 없어요`)
}

console.log("\n천문 현상과 이번 주말")
const eventsPage = await get("/events")
let firstEvent = null
if (eventsPage.status !== 200) fail(`/events 응답이 ${eventsPage.status}예요`)
else {
  if (!canonicalOf(eventsPage.body)) fail("/events에 대표 주소(canonical)가 없어요")
  firstEvent = /href="(\/events\/[^"]+)"/.exec(eventsPage.body)?.[1] ?? null
  // 다가오는 현상이 하나도 없는 때(한 해의 목록이 끝났을 때)는 현상 페이지를 건너뛴다
  if (!firstEvent) console.log("  다가오는 현상이 없어 현상 페이지는 건너뛰어요")
}
if (firstEvent) {
  const { status, body } = await get(firstEvent)
  if (status !== 200) fail(`${firstEvent} 응답이 ${status}예요`)
  else {
    const title = decode(/<title>([^<]*)<\/title>/.exec(body)?.[1] ?? "")
    // 제목은 "사분의자리 유성우 2027: 언제 어디서 볼까 | 별볼일"이다
    const name = title.split(/ \d{4}:/)[0].trim()
    const text = visibleText(body)
    if (!canonicalOf(body)) fail(`${firstEvent}에 대표 주소(canonical)가 없어요`)
    if (!name || !text.includes(name)) fail(`${firstEvent}의 본문에 현상 이름("${name}")이 없어요`)
    else console.log(`  ${name}: 대표 주소 ${canonicalOf(body)}, 본문 ${text.length}자`)
  }
}
const weekend = await get("/weekend")
if (weekend.status !== 200) fail(`/weekend 응답이 ${weekend.status}예요`)
else {
  if (!canonicalOf(weekend.body)) fail("/weekend에 대표 주소(canonical)가 없어요")
  if (!visibleText(weekend.body).includes("이번 주말")) fail("/weekend의 본문에 \"이번 주말\"이 없어요")
}

console.log("\n별 보기 안내")
for (const [path, h1] of GUIDE_PAGES) {
  if (sitemap.status === 200 && !paths.includes(path)) fail(`사이트맵에 ${path}가 없어요`)
  const { status, body } = await get(path)
  if (status !== 200) {
    fail(`${path} 응답이 ${status}예요`)
    continue
  }
  const html = body.replace(/<script[\s\S]*?<\/script>/gi, " ")
  const heading = decode(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1]?.replace(/<[^>]+>/g, "") ?? "").trim()
  const canonical = canonicalOf(body)
  if (heading !== h1) fail(`${path}의 h1이 "${h1}"이 아니에요("${heading}")`)
  if (!canonical || !canonical.endsWith(path)) fail(`${path}의 대표 주소가 맞지 않아요(${canonical})`)
  else console.log(`  ${h1}: 대표 주소 ${canonical}, 본문 ${visibleText(body).length}자`)
}

console.log(`\n사이트맵의 앞 ${SITEMAP_SAMPLE}개`)
for (const path of paths.slice(0, SITEMAP_SAMPLE)) {
  const { status } = await get(path)
  if (status !== 200) fail(`사이트맵의 ${path} 응답이 ${status}예요`)
}

console.log("\n명소 페이지")
const candidates = chosen ? chosen.map((id) => `/s/${id}`) : paths.filter((path) => /^\/s\/\d+$/.test(path)).slice(0, SPOT_TRIES)
let passed = 0
const skipped = []
for (const path of candidates) {
  if (!chosen && passed >= SPOT_PAGES) break
  const result = await checkSpot(path)
  if (result.ok) passed += 1
  else if (result.fatal) fail(result.fatal)
  else if (chosen) fail(`${path}: ${result.reason}`)
  else {
    skipped.push(`${path}: ${result.reason}`)
    console.log(`  건너뜀: ${result.reason}`)
  }
}
if (!chosen && passed < SPOT_PAGES) fail(`본문이 있는 명소 페이지를 ${SPOT_PAGES}곳 찾지 못했어요(${passed}곳)`)

console.log("")
if (skipped.length > 0) console.log(`본문 없이 건너뛴 명소 ${skipped.length}곳(겨울 통제나 예보 없음일 수 있어요)`)
if (failures.length > 0) {
  console.log(`실패 ${failures.length}건`)
  process.exit(1)
}
console.log("모두 통과했어요.")
