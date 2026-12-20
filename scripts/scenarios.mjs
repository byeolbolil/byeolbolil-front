/**
 * 쓰는 사람의 흐름을 실제 브라우저로 따라 하며, 화면끼리 어긋나지 않는지 확인한다. 어긋나면 실패로 끝난다.
 *
 *     pnpm dev                       # 다른 터미널에서, NEXT_PUBLIC_API_URL을 백엔드로 맞춘 뒤
 *     pnpm scenarios                 # 또는 node scripts/scenarios.mjs --base http://localhost:3000 [--only 이름]
 *
 * `pnpm walkthrough`가 화면을 하나씩 열어 보며 찍는 것이라면, 이것은 여러 화면을 오가는 흐름에서 생기는 어긋남을 잡는다.
 * 고친 버그마다 그 버그를 다시 밟는 흐름을 여기에 더한다. 값 자체가 아니라 화면끼리 같은 것을 말하는지(장소 화면의 밤과
 * 지도의 밤, 시간 막대의 날짜 순서)를 본다.
 *
 * 추천, 구름, 장소 API는 녹화본(scripts/fixtures/scenarios-api.json)을 틀고 브라우저 시계도 녹화한 시각에 맞춘다.
 * 그래서 그날 날씨와 상관없이 같은 밤으로 돈다. 화면이 새 API를 부르면 가볼 만한 곳이 여럿인 밤에
 * `--record`를 붙여 실제 백엔드로 다시 녹화한다(scripts/api-tape.mjs). 로그인 관련 호출은 브라우저 안에서 401로 답한다.
 */
import { readFileSync } from "node:fs"
import { chromium } from "playwright"
import { apiTape, BRIEF_MISS, fromTape } from "./api-tape.mjs"
import { fakeAlerts } from "./fake-alerts.mjs"
import { fakePlans, planOf } from "./fake-plans.mjs"
import { fakeReports } from "./fake-reports.mjs"
import { waitForTurn } from "./run-queue.mjs"

const args = process.argv.slice(2)
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`)
  return index >= 0 ? args[index + 1] : fallback
}
const BASE = option("base", "http://localhost:3000")
const ONLY = option("only", null)
const tape = apiTape("scripts/fixtures/scenarios-api.json", { record: args.includes("--record"), origin: BASE })
const ORIGIN = { latitude: 37.55, longitude: 126.91 }
const VIEWPORTS = {
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
}
const KNOWN_CONSOLE_NOISE = [/status of 401/, /GPU stall due to ReadPixels/]

const failures = []
const check = (condition, message) => {
  if (!condition) failures.push(message)
  console.log(`  ${condition ? "ok  " : "FAIL"} ${message}`)
}

/** 새 창에서 첫 화면을 연다. 뒤로 가기로 사이트를 떠나는지 알 수 있게 빈 페이지를 먼저 연다 */
/** 좌표로 물은 명소 목록의 답. 경고창 아래의 소개로 쓰인다 */
const SPOT_ABOUTS = [
  { id: 2, title: "평창 육백마지기", kind: "OPEN_SITE", description: "청옥산 정상부의 너른 초원이에요.", guide: "주차장에서 바로 하늘이 트여요." },
  { id: 68, title: "남원 정령치휴게소", kind: "OPEN_SITE", description: "지리산 정령치 고갯마루의 휴게소예요.", guide: "휴게소 주차장에 차를 대고 봐요." },
  { id: 70, title: "무주 적상산 전망대", kind: "OPEN_SITE", description: "적상호 옆 해발 850m쯤의 전망대예요.", guide: "전망대 주차장에 차를 대요." },
]

async function open(browser, kind, { setup = null, ready = ".bb .tonight .sky-text h1", path = "", firstVisit = false, placeView = true } = {}) {
  const context = await browser.newContext({
    ...VIEWPORTS[kind],
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    // 알림 권한은 미리 준다. 권한 창은 브라우저가 띄우는 것이라 시나리오가 누를 수 없다
    permissions: ["geolocation", "notifications"],
    geolocation: ORIGIN,
  })
  await tape.attach(context)
  // 첫 방문 안내("처음 별 보러 간다면")는 이미 본 브라우저로 연다. 안내가 뜨는 흐름은 firstVisit으로 따로 본다
  if (!firstVisit) {
    await context.addInitScript(() => {
      try {
        window.localStorage.setItem("bb.firstGuide", "1")
      } catch {
        // about:blank에는 저장소가 없다
      }
    })
  }
  await context.route("**/api/v1/auth/**", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      headers: { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" },
      body: JSON.stringify({ success: false, status: 401, message: "scenarios" }),
    }),
  )
  // 관측 후기는 녹화하지 않는다. 시나리오가 따로 흉내 내지 않으면 후기가 없는 명소로 답한다
  await fakeReports({ now: tapeNow, origin: BASE }).setup(context)
  // 알림도 녹화하지 않는다. 시나리오가 따로 흉내 내지 않으면 알림을 켠 적 없는 사람으로 답한다
  await fakeAlerts({ origin: BASE }).setup(context)
  // 계획과 의견도 녹화하지 않는다. 시나리오가 따로 흉내 내지 않으면 계획이 없는 사람으로 답한다
  await fakePlans({ now: tapeNow, origin: BASE }).setup(context)
  // 길이 막힌 명소의 경고창은 좌표로 명소 목록을 물어 소개를 받는다. 녹화본에 없어서 몇 곳의 소개로 답한다
  await context.route(/\/api\/v1\/spots\?.*lat=/, (route) =>
    route.fulfill({
      headers: { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" },
      json: { success: true, status: 200, message: "scenarios", data: SPOT_ABOUTS },
    }),
  )
  // 녹화본에 없는 상황(가볼 만한 곳이 없는 밤 같은)은 응답을 고쳐서 만든다
  if (setup) await setup(context)
  const page = await context.newPage()
  const errors = []
  page.on("console", (message) => {
    if (message.type() !== "error") return
    if (KNOWN_CONSOLE_NOISE.some((pattern) => pattern.test(message.text()))) return
    errors.push(message.text())
  })
  page.on("pageerror", (error) => errors.push(String(error)))
  await page.goto("about:blank")
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" })
  await page.waitForSelector(ready, { timeout: 90_000 })
  // 장소 화면의 일곱 밤 등급이 올 때까지 기다린다. 장소 화면이 없는 페이지(명소 모음)는 기다리지 않는다
  if (placeView) await placeNightsSettled(page)
  return { context, page, errors }
}

/**
 * 장소 화면의 일곱 밤 등급이 올 때까지 기다린다. 명소 주소는 서버가 그린 장소 화면을 앱이 이어받는데, 서버는 녹화본이 아니라
 * 실제 백엔드에 묻고 실제 시계로 밤을 고르므로 이어받기 전의 장소 화면은 녹화한 밤과 다르다. 이어받은 뒤에 화면을 본다
 */
const placeNightsSettled = (page) =>
  page
    .waitForFunction(() => document.querySelectorAll('.bb .place-view .nights button:not([data-level="NONE"])').length > 2, null, { timeout: 30_000 })
    .catch(() => {})

const heroName = (page) => page.locator(".bb .tonight .sky-text h1").first().innerText()
/** 장소 화면의 글. 좁은 화면 맨 위의 후보 줄(다른 곳의 이름이 다 들어 있다)은 뺀다 */
const placeViewText = (page) =>
  page.evaluate(() => {
    const view = document.querySelector(".bb .place-view")
    if (!view) return ""
    const copy = view.cloneNode(true)
    copy.querySelectorAll(".cand-strip").forEach((node) => node.remove())
    document.body.append(copy)
    const text = copy.innerText
    copy.remove()
    return text
  })
const sheetCount = (page) => page.locator(".bb .sheet").count()
const settle = (page, ms = 1200) => page.waitForTimeout(ms)
/**
 * 장소 화면 아래 막대의 버튼이 지금 보이는 곳 안에 있는지. 좁은 화면은 아래 탭 위, 1200px부터는 카드 칸(.panel > .view)
 * 안이다. 버튼 한가운데에 다른 것이 덮여 있지 않은지도 본다
 */
const barInView = (page) =>
  page.evaluate(() => {
    const go = document.querySelector(".bb .place-view .plan-bar .plan-go")
    if (!go) return false
    const rect = go.getBoundingClientRect()
    let bottom = window.innerHeight
    const nav = document.querySelector(".bb .nav")
    if (nav && getComputedStyle(nav).position === "fixed") bottom = Math.min(bottom, nav.getBoundingClientRect().top)
    for (let node = go.parentElement; node; node = node.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight) {
        bottom = Math.min(bottom, node.getBoundingClientRect().bottom)
        break
      }
    }
    if (rect.height === 0 || rect.top < 0 || rect.bottom > bottom + 1) return false
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
    return hit !== null && go.contains(hit)
  })
/**
 * `selector` 안에서 보이는 버튼과 링크 가운데 바탕이 강조색(별빛 --star, 예전 북마크의 하늘색 --sky-clear)으로 칠해진 것의 이름.
 * 한 화면에 강조색 바탕 버튼은 하나만 둔다(docs/DESIGN.md "버튼")
 */
const filledAccents = (page, selector) =>
  page.evaluate((selector) => {
    const root = document.querySelector(selector)
    if (!root) return null
    const probe = document.createElement("i")
    root.appendChild(probe)
    const colorOf = (token) => {
      probe.style.color = `var(${token})`
      return getComputedStyle(probe).color
    }
    const accents = [colorOf("--star"), colorOf("--sky-clear")]
    probe.remove()
    return [...root.querySelectorAll("button, a")]
      .filter((node) => node.getClientRects().length > 0 && accents.includes(getComputedStyle(node).backgroundColor))
      .map((node) => (node.getAttribute("aria-label") || node.textContent || "").trim())
  }, selector)
/** 장소 화면을 `share`(0~1)만큼 내린다. 1이면 장소 화면의 끝이 보이는 곳의 아래에 닿는다 */
const scrollPlaceView = async (page, share) => {
  await page.evaluate((share) => {
    const view = document.querySelector(".bb .place-view")
    // 넓은 화면은 카드 칸(.panel > .view)이 따로 스크롤한다. 안쪽에도 .view가 있어서 실제로 스크롤하는 조상을 찾는다
    let own = null
    for (let node = view.parentElement; node; node = node.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight) {
        own = node
        break
      }
    }
    let bottom = own ? own.getBoundingClientRect().bottom : window.innerHeight
    const nav = document.querySelector(".bb .nav")
    if (!own && nav && getComputedStyle(nav).position === "fixed") bottom = nav.getBoundingClientRect().top
    const delta = (view.getBoundingClientRect().bottom - bottom) * share
    // 부드러운 스크롤이면 기다리는 동안 다 내려가지 않으므로 바로 옮긴다
    if (own) own.scrollBy({ top: delta, behavior: "instant" })
    else window.scrollBy({ top: delta, behavior: "instant" })
  }, share)
  await settle(page, 400)
}
/** 장소 화면의 후기 카드를 눌러 후기 화면을 연다. 후기를 다 받을 때까지 기다린다 */
async function openReviews(page) {
  const card = page.locator(".bb .place-view .review-card")
  await card.waitFor({ timeout: 15_000 })
  await card.click()
  const screen = page.locator(".bb .reviews")
  await screen.waitFor({ timeout: 5_000 })
  await page.waitForFunction(() => !document.querySelector(".bb .reviews-body > .calm"), null, { timeout: 5_000 }).catch(() => {})
  return screen
}

/** 후기 화면에서 후기 시트를 열고 어젯밤, 잘 보였어요를 고른 뒤 사진을 붙인다. 촬영 정보를 읽을 때까지 기다린다 */
async function openReportWithPhoto(page, file) {
  const screen = await openReviews(page)
  await screen.getByRole("button", { name: "후기 남기기" }).click()
  const sheet = page.locator(".bb .sheet")
  await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 10_000 })
  await sheet.getByRole("button", { name: "어젯밤" }).click()
  await sheet.getByRole("button", { name: "잘 보였어요" }).click()
  await sheet.getByLabel("사진이나 영상 고르기").setInputFiles(file)
  await sheet.locator(".media-shot").waitFor({ timeout: 15_000 }).catch(() => {})
  return sheet
}
/** 후기 시트에서 골라 둔 장비 칩의 이름. 고른 것이 없으면 null */
async function pressedGear(sheet) {
  const chip = sheet.locator('.gear-chips button[aria-pressed="true"]')
  return (await chip.count()) === 0 ? null : (await chip.first().innerText()).trim()
}
/** 장비 패널의 저장 버튼이 화면 안에 다 보이는지 */
async function saveVisible(panel) {
  return panel
    .getByRole("button", { name: "저장", exact: true })
    .evaluate((button) => {
      const box = button.getBoundingClientRect()
      const view = window.visualViewport
      return box.height > 0 && box.top >= 0 && box.bottom <= (view?.height ?? window.innerHeight)
    }, null, { timeout: 3_000 })
    .catch(() => false)
}

/** 날짜 칸의 이름 부분. 칸의 aria-label은 "월요일 밤 11월 30일, 별 보기 좋아요"이다 */
const nightNameOf = (label) => label?.match(/^(.*?) \d+월 \d+일/)?.[1] ?? null
async function pressedNight(page, selector) {
  const label = await page.locator(`${selector} button[aria-pressed="true"]`).first().getAttribute("aria-label").catch(() => null)
  return nightNameOf(label)
}
async function nightAt(page, selector, index) {
  return nightNameOf(await page.locator(`${selector} button`).nth(index).getAttribute("aria-label"))
}
/** 지도 아래 안내의 첫 문장이 말하는 밤. "월요일 밤의 구름이에요" */
async function mapNight(page) {
  const text = await page.locator(".bb .map-card.bl:visible, .bb .map-legend:visible").first().innerText().catch(() => "")
  return text.match(/^(.*?)의 구름이에요/)?.[1] ?? null
}
async function cloudLayer(page) {
  await page.getByRole("button", { name: "구름", exact: true }).click()
  await page.waitForSelector(".bb .timebar", { timeout: 30_000 })
  await settle(page, 1500)
}
/** 고른 자리의 하늘 밝기와 지역 이름. 지도를 누른 자리는 화면 크기마다 달라 녹화본에 없으므로 같은 값으로 답한다 */
async function fakePickApis(context, lightsInView) {
  const cors = { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" }
  await context.route(/\/api\/v1\/recommendations\/sky\?/, (route) => {
    const url = new URL(route.request().url())
    const data = { latitude: Number(url.searchParams.get("lat")), longitude: Number(url.searchParams.get("lon")), skyBrightness: 0.82, skyClass: "DARK", skyRank: 1, litSurroundings: false, ...(lightsInView ? { lightsInView } : {}) }
    return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ success: true, status: 200, message: "scenarios", data }) })
  })
  await context.route(/\/api\/v1\/geocode\/reverse\?/, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ success: true, status: 200, message: "scenarios", data: { name: "강릉시 왕산면" } }) }),
  )
}

/** 지도의 빈 곳을 골라 그 자리의 카드를 띄운다. 넓은 화면은 누르고, 좁은 화면은 지도 탭에서 꾹 누른다 */
async function pickOnMap(page, context, kind) {
  if (kind === "mobile") await page.getByRole("tab", { name: "지도" }).click()
  await page.waitForSelector(".bb .pin", { timeout: 60_000 })
  await settle(page, 2500)
  // 표식이 없는 동해를 누른다. 지도가 얼마나 넓게 보이든 한국 가까이를 고르도록 가장 동쪽, 가장 북쪽 표식에서 조금 벗어난 자리를 잡는다
  const box = await page.locator(".bb .maplibregl-canvas:visible").first().boundingBox()
  const point = await page.evaluate((map) => {
    const inside = (rect) => rect.width > 0 && rect.left >= map.x && rect.right <= map.x + map.width && rect.top >= map.y && rect.bottom <= map.y + map.height
    const pins = [...document.querySelectorAll(".bb .pin")].map((pin) => pin.getBoundingClientRect()).filter(inside)
    // 표식의 폭에는 이름표가 들어 있어 왼쪽 끝에서 잰다
    const x = Math.max(...pins.map((rect) => rect.left)) + 40
    return { x: Math.min(x, map.x + map.width - 24), y: Math.min(...pins.map((rect) => rect.top)) - 5 }
  }, box)
  if (kind === "mobile") {
    const cdp = await context.newCDPSession(page)
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] })
    await page.waitForTimeout(700)
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  } else {
    await page.mouse.click(point.x, point.y)
  }
  await page.locator(".bb .pickcard").waitFor({ timeout: 10_000 })
}

/**
 * 로그인과 회원 API를 브라우저 안에서 흉내 낸다. 닉네임 겹침은 서버처럼 대소문자를 가리지 않고 본다.
 * `loggedIn`이면 저장된 로그인이 있는 사람으로 시작한다. 재발급은 서버처럼 리프레시 토큰을 한 번 쓰면 바꾸므로,
 * 앞 재발급이 끝나기 전에 온 재발급은 옛 토큰을 들고 온 것으로 보고 401로 답한다.
 */
/**
 * 회원 API를 흉내 낸다. `socialSignup`이면 소셜 로그인 버튼이 곧 가입이 되어, 서버가 로그인시키고
 * 콜백으로 welcome=1을 붙여 돌려보낸 것처럼 한다.
 */
function fakeMembers({ nickname, taken = [], loggedIn = true, provider = "KAKAO", withdrawal = "ok", socialSignup = false, firstToken = null }) {
  const server = { nickname, loggedIn, patches: [], registers: [], codes: [], reissues: 0, rejected: 0, withdrawals: [], password: "password1!", failures: 0, resetCodes: [] }
  let rotating = false
  const cors = {
    "access-control-allow-origin": BASE,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  }
  const reply = (route, status, body) =>
    route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) })
  const json = (route, data) => reply(route, 200, { success: true, status: 200, message: "scenarios", data })
  const isTaken = (name) => taken.some((other) => other.toLowerCase() === name.toLowerCase())
  const setup = async (context) => {
    await context.route("**/api/v1/auth/reissue", async (route) => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      if (!server.loggedIn) return reply(route, 401, { success: false, status: 401, message: "scenarios" })
      server.reissues += 1
      if (rotating) {
        server.rejected += 1
        return reply(route, 401, { success: false, status: 401, message: "scenarios" })
      }
      rotating = true
      await new Promise((resolve) => setTimeout(resolve, 400))
      rotating = false
      // `firstToken`을 주면 첫 재발급만 그 토큰으로 답한다. 이미 만료된 토큰을 든 사람을 만들 때 쓴다
      return json(route, { accessToken: firstToken && server.reissues === 1 ? firstToken : "scenarios-token" })
    })
    // 인증 메일은 늘 123456을 보낸 것으로 친다
    await context.route("**/api/v1/auth/email-code", (route) => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      server.codes.push(route.request().postDataJSON().email)
      return reply(route, 200, { success: true, status: 200, message: "scenarios" })
    })
    // 이메일 로그인. 서버처럼 다섯 번 틀리면 맞는 비밀번호도 429로 막는다
    await context.route("**/api/v1/auth/login", (route) => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      if (server.failures >= 5) return reply(route, 429, { success: false, status: 429, message: "scenarios" })
      if (route.request().postDataJSON().password !== server.password) {
        server.failures += 1
        return reply(route, 401, { success: false, status: 401, message: "이메일 또는 비밀번호가 일치하지 않습니다." })
      }
      server.failures = 0
      server.loggedIn = true
      return json(route, { accessToken: "scenarios-token" })
    })
    // 재설정 코드는 늘 654321을 보낸 것으로 친다
    await context.route("**/api/v1/auth/password-reset/code", (route) => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      server.resetCodes.push(route.request().postDataJSON().email)
      return reply(route, 200, { success: true, status: 200, message: "scenarios" })
    })
    await context.route("**/api/v1/auth/password-reset", (route) => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      const body = route.request().postDataJSON()
      if (body.code !== "654321") return reply(route, 400, { success: false, status: 400, message: "인증 코드가 맞지 않습니다." })
      server.password = body.newPassword
      server.failures = 0
      return reply(route, 200, { success: true, status: 200, message: "scenarios" })
    })
    await context.route("**/api/v1/members/me/password", (route) => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      const body = route.request().postDataJSON()
      if (body.currentPassword !== server.password) return reply(route, 400, { success: false, status: 400, message: "비밀번호가 맞지 않습니다." })
      server.password = body.newPassword
      return json(route, { accessToken: "scenarios-token-2" })
    })
    await context.route("**/api/v1/auth/register", (route) => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      const body = route.request().postDataJSON()
      if (body.emailCode !== "123456") return reply(route, 400, { success: false, status: 400, message: "인증 코드가 맞지 않습니다." })
      if (body.agreedToTerms !== true) {
        return reply(route, 400, {
          success: false,
          status: 400,
          message: "유효성 검사에 실패하였습니다.",
          data: { agreedToTerms: "만 14세 이상이고 약관에 동의해야 가입할 수 있습니다." },
        })
      }
      server.registers.push(body)
      server.nickname = body.nickname
      server.loggedIn = true
      return json(route, { accessToken: "scenarios-token" })
    })
    await context.route("**/api/v1/bookmarks**", (route) => json(route, []))
    await context.route("**/api/v1/members/exists/nickname**", (route) => {
      const name = new URL(route.request().url()).searchParams.get("nickname") ?? ""
      return json(route, { validated: !isTaken(name) })
    })
    // 소셜 회원 탈퇴: 표를 받아 제공자 로그인 주소로 가면, 서버가 탈퇴시키고 첫 화면으로 돌려보낸 것처럼 한다
    await context.route("**/api/v1/members/me/withdrawal-ticket", (route) => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      return json(route, { authorizationUrl: `/oauth2/authorization/${provider.toLowerCase()}?withdraw=scenarios-ticket` })
    })
    await context.route("**/oauth2/authorization/**", (route) => {
      if (socialSignup && !route.request().url().includes("withdraw=")) {
        server.loggedIn = true
        return route.fulfill({ status: 302, headers: { location: `${BASE}/oauth/callback?welcome=1` } })
      }
      server.withdrawals.push(route.request().url())
      if (withdrawal === "ok") server.loggedIn = false
      const back = withdrawal === "ok" ? "/?withdrawn=1" : "/?withdrawal=failed"
      return route.fulfill({ status: 302, headers: { location: `${BASE}${back}` } })
    })
    await context.route("**/api/v1/members/me", (route) => {
      const request = route.request()
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      if (request.method() === "DELETE") {
        const password = request.postDataJSON()?.password
        server.withdrawals.push(password)
        if (password !== "password1!") return reply(route, 400, { success: false, status: 400, message: "비밀번호가 맞지 않습니다." })
        server.loggedIn = false
        return reply(route, 200, { success: true, status: 200, message: "scenarios" })
      }
      if (request.method() === "PATCH") {
        const name = request.postDataJSON().nickname
        server.patches.push(name)
        if (isTaken(name)) return reply(route, 409, { success: false, status: 409, message: "이미 쓰는 닉네임입니다." })
        server.nickname = name
      }
      return json(route, { memberId: 1, nickname: server.nickname, authProvider: provider, email: "star@example.com" })
    })
  }
  return { server, setup }
}
const fieldError = (page) => page.locator(".bb .sheet .field-error").first().innerText().catch(() => "")
const waitFieldError = (page, text) =>
  page
    .waitForFunction((want) => document.querySelector(".bb .sheet .field-error")?.textContent?.includes(want), text, { timeout: 5_000 })
    .catch(() => {})

/** 알림 시나리오에서 북마크해 둔 곳 */
const SAVED_SPOT = { bookmarkId: 1, type: "SPOT", spotId: 1, name: "강릉 안반데기", latitude: 37.6263, longitude: 128.7394, address: "강원 강릉시", memo: null }

/**
 * 기준을 바꾼 추천 요청에 녹화본의 기본 기준 응답을 준다. 녹화본은 기본 기준으로만 녹화돼 있어서, 기준을 바꾸는 흐름에서
 * 추천이 비지 않게 한다. 추천 내용은 보지 않고 다른 API로 무엇이 나가는지만 볼 때 쓴다.
 */
async function answerAsDefaultCriteria(context, changed) {
  const responses = JSON.parse(readFileSync("scripts/fixtures/scenarios-api.json", "utf8")).responses
  await context.route("**/api/v1/recommendations/**", (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() !== "GET" || !url.search.includes(changed)) return route.fallback()
    const saved = responses[`GET ${url.pathname}${url.search.replace(changed, "preferBefore=02%3A00")}`]
    if (!saved) return route.fallback()
    return route.fulfill({
      status: saved.status,
      contentType: saved.contentType,
      headers: { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" },
      body: saved.body,
    })
  })
}

/** 머리의 설정 버튼으로 설정 시트를 연다 */
async function openSettings(page) {
  await page.getByRole("button", { name: "설정", exact: true }).first().click()
  const sheet = page.locator(".bb .sheet")
  await sheet.waitFor({ timeout: 5_000 })
  return sheet
}

/** 후기 사진 시나리오에 쓰는 별 사진. 3000x2000이고 기종, 렌즈, 촬영 값과 위치(GPS)가 EXIF에 들어 있다 */
const STAR_PHOTO = readFileSync(new URL("./fixtures/star-photo.jpg", import.meta.url))

/** JPEG의 가로세로. SOF 표식에서 읽는다 */
function jpegSize(buffer) {
  let offset = 2
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) return null
    const marker = buffer[offset + 1]
    const length = buffer.readUInt16BE(offset + 2)
    if (marker >= 0xc0 && marker <= 0xc3) return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) }
    offset += 2 + length
  }
  return null
}

/** EXIF(APP1) 묶음이 남아 있는지. 위치 정보도 여기에 든다 */
const hasExif = (buffer) => buffer.includes(Buffer.from("Exif\0\0", "binary"))

/**
 * 찍은 시각만 EXIF에 든 JPEG. 별 사진의 EXIF 묶음을 빼고 DateTimeOriginal 하나만 든 묶음을 넣는다.
 * @param {string} taken "2026:11:20 23:10:00"
 */
function photoTakenAt(taken) {
  // TIFF(리틀 엔디언): IFD0에 Exif IFD를 가리키는 칸 하나, Exif IFD에 DateTimeOriginal 하나
  const tiff = Buffer.alloc(64)
  tiff.write("II", 0, "latin1")
  tiff.writeUInt16LE(42, 2)
  tiff.writeUInt32LE(8, 4)
  tiff.writeUInt16LE(1, 8)
  tiff.writeUInt16LE(0x8769, 10)
  tiff.writeUInt16LE(4, 12)
  tiff.writeUInt32LE(1, 14)
  tiff.writeUInt32LE(26, 18)
  tiff.writeUInt32LE(0, 22)
  tiff.writeUInt16LE(1, 26)
  tiff.writeUInt16LE(0x9003, 28)
  tiff.writeUInt16LE(2, 30)
  tiff.writeUInt32LE(20, 32)
  tiff.writeUInt32LE(44, 36)
  tiff.writeUInt32LE(0, 40)
  tiff.write(taken, 44, "latin1")
  const header = Buffer.from([0x45, 0x78, 0x69, 0x66, 0, 0])
  const app1 = Buffer.alloc(4)
  app1.writeUInt16BE(0xffe1, 0)
  app1.writeUInt16BE(2 + header.length + tiff.length, 2)
  // 원래 사진의 APP1(EXIF) 묶음은 뺀다
  const parts = [STAR_PHOTO.subarray(0, 2), app1, header, tiff]
  let offset = 2
  while (offset < STAR_PHOTO.length && STAR_PHOTO[offset] === 0xff) {
    const marker = STAR_PHOTO[offset + 1]
    if (marker === 0xda) break
    const length = STAR_PHOTO.readUInt16BE(offset + 2)
    if (marker !== 0xe1) parts.push(STAR_PHOTO.subarray(offset, offset + 2 + length))
    offset += 2 + length
  }
  parts.push(STAR_PHOTO.subarray(offset))
  return Buffer.concat(parts)
}

/**
 * 갤럭시처럼 짠 작은 DNG. IFD0은 무손실 JPEG(SOF3) RAW 데이터 자리이고 방향은 6(시계 방향 90도)이다. SubIFD에 별 사진을
 * 압축 7 미리보기로 넣는다. 별 사진 자체의 EXIF(SONY 기종, 강릉 위치)는 그대로 두고, RAW의 EXIF에는 다른 기종과 위치,
 * 찍은 시각을 넣어 어느 쪽에서 읽었는지 가린다. 실제 갤럭시 S23 Ultra DNG(raw.pixls.us 표본)의 짜임을 따랐다.
 * `broken`이면 미리보기 없이 RAW 데이터만 있다.
 * @param {{ taken: string, broken?: boolean }} options taken은 "2026:11:20 23:10:00"
 */
function galaxyDng({ taken, broken = false }) {
  const bytes = []
  const u16 = (value) => bytes.push(value & 0xff, value >> 8)
  const u32 = (value) => bytes.push(value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, value >>> 24)
  const align = () => bytes.length % 2 && bytes.push(0)
  const put = (data) => {
    align()
    const at = bytes.length
    for (const byte of data) bytes.push(byte)
    return at
  }
  const encode = (type, value) => {
    if (type === 2) return { count: value.length + 1, data: [...Buffer.from(`${value}\0`, "latin1")] }
    if (type === 1) return { count: value.length, data: value }
    const out = []
    for (const n of value) {
      if (type === 3) out.push(n & 0xff, n >> 8)
      else out.push(n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, n >>> 24)
    }
    return { count: type === 5 ? value.length / 2 : value.length, data: out }
  }
  /** IFD를 쓰고 그 자리를 준다. 4바이트를 넘는 값은 IFD 바로 뒤에 둔다 */
  const ifd = (fields) => {
    align()
    const start = bytes.length
    const sorted = [...fields].sort((a, b) => a[0] - b[0])
    const overflowAt = start + 2 + sorted.length * 12 + 4
    const overflow = []
    u16(sorted.length)
    for (const [tag, type, value] of sorted) {
      const { count, data } = encode(type, value)
      u16(tag)
      u16(type)
      u32(count)
      if (data.length <= 4) bytes.push(...[...data, 0, 0, 0, 0].slice(0, 4))
      else {
        u32(overflowAt + overflow.length)
        overflow.push(...data)
        if (overflow.length % 2) overflow.push(0)
      }
    }
    u32(0)
    bytes.push(...overflow)
    return start
  }
  bytes.push(0x49, 0x49, 42, 0, 0, 0, 0, 0)
  // 무손실 JPEG 머리만 있는 RAW 데이터 자리. 브라우저가 풀지 못하므로 미리보기로 고르면 안 된다
  const rawData = [0xff, 0xd8, 0xff, 0xc3, 0, 11, 12, 0x07, 0xd0, 0x0b, 0xb8, 1, 1, 0x11, 0, 0xff, 0xda, 0, 8, 1, 1, 0, 1, 0, 0, 0x12, 0x34, 0xff, 0xd9]
  const rawAt = put(rawData)
  const previewAt = broken ? 0 : put(STAR_PHOTO)
  const sub = broken
    ? null
    : ifd([
        [0x00fe, 4, [1]],
        [0x0100, 4, [3000]],
        [0x0101, 4, [2000]],
        [0x0102, 3, [8, 8, 8]],
        [0x0103, 3, [7]],
        [0x0106, 3, [6]],
        [0x0111, 4, [previewAt]],
        [0x0115, 3, [3]],
        [0x0117, 4, [STAR_PHOTO.length]],
      ])
  const exif = ifd([
    [0x829a, 5, [1, 8]],
    [0x829d, 5, [18, 10]],
    [0x8827, 3, [800]],
    [0x9003, 2, taken],
    [0x920a, 5, [63, 10]],
  ])
  // 동해 쪽 37.7, 128.6. 미리보기 속 별 사진의 위치(37.6167, 128.7333)와 다르다
  const gps = ifd([
    [0x0000, 1, [2, 2, 0, 0]],
    [0x0001, 2, "N"],
    [0x0002, 5, [37, 1, 42, 1, 0, 1]],
    [0x0003, 2, "E"],
    [0x0004, 5, [128, 1, 36, 1, 0, 1]],
  ])
  const ifd0 = ifd([
    [0x00fe, 4, [0]],
    [0x0100, 4, [3000]],
    [0x0101, 4, [2000]],
    [0x0103, 3, [7]],
    [0x0106, 3, [34892]],
    [0x010f, 2, "samsung"],
    [0x0110, 2, "Galaxy S23 Ultra"],
    [0x0111, 4, [rawAt]],
    [0x0112, 3, [6]],
    [0x0115, 3, [3]],
    [0x0117, 4, [rawData.length]],
    ...(sub ? [[0x014a, 4, [sub]]] : []),
    [0x8769, 4, [exif]],
    [0x8825, 4, [gps]],
    [0xc612, 1, [1, 4, 0, 0]],
  ])
  const out = Buffer.from(bytes)
  out.writeUInt32LE(ifd0, 4)
  return out
}

/**
 * 시나리오에 쓸 짧은 MP4를 브라우저에서 녹화한다. 이 저장소에는 영상 변환기가 없고, 녹화한 영상은 그 브라우저에서
 * 재생된다는 것이 보장된다. 길이를 적지 않는 녹화본이라 앱이 끝으로 넘겨 길이를 읽는 길도 함께 밟는다.
 * 휴대폰 영상처럼 moov/udta에 촬영 위치(©xyz)를 넣어 둔다. 조각난 MP4(moof)는 데이터 위치를 moof에서 세므로 moov가
 * 길어져도 재생된다.
 */
let clipCache = null
/** 녹화는 화면 크기와 상관없으니 따로 연 빈 창에서 한 번만 한다. 휴대폰 흉내를 낸 창에서는 녹화가 비어 나올 때가 있다 */
async function recordedClip(browser) {
  if (clipCache) return clipCache
  const page = await browser.newPage()
  try {
    clipCache = await recordClip(page)
  } finally {
    await page.close()
  }
  return clipCache
}

async function recordClip(page) {
  const base64 = await page.evaluate(async () => {
    const canvas = document.createElement("canvas")
    canvas.width = 320
    canvas.height = 180
    const context = canvas.getContext("2d")
    const stream = canvas.captureStream(30)
    const recorder = new MediaRecorder(stream, { mimeType: "video/mp4;codecs=vp9" })
    const chunks = []
    recorder.ondataavailable = (event) => chunks.push(event.data)
    const stopped = new Promise((resolve) => (recorder.onstop = resolve))
    recorder.start(100)
    const started = performance.now()
    await new Promise((resolve) => {
      const draw = () => {
        const t = (performance.now() - started) / 1000
        context.fillStyle = "#0b1020"
        context.fillRect(0, 0, 320, 180)
        context.fillStyle = "#fff"
        context.beginPath()
        context.arc(40 + t * 100, 60, 4, 0, Math.PI * 2)
        context.fill()
        if (t < 1.5) requestAnimationFrame(draw)
        else resolve()
      }
      draw()
    })
    recorder.stop()
    await stopped
    const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer())
    let binary = ""
    for (const byte of bytes) binary += String.fromCharCode(byte)
    return btoa(binary)
  })
  return withLocation(Buffer.from(base64, "base64"))
}

/** 영상에 넣는 촬영 위치. 올린 파일에 이 글자가 남아 있으면 안 된다 */
const CLIP_LOCATION = "+37.6584+128.7322+1100.000/"

/** 맨 위 moov 상자 끝에 udta/©xyz를 붙이고 moov 크기를 고친다 */
function withLocation(mp4) {
  const atom = (type, payload) => {
    const head = Buffer.alloc(8)
    head.writeUInt32BE(8 + payload.length, 0)
    head.write(type, 4, "latin1")
    return Buffer.concat([head, payload])
  }
  const xyz = atom("\u00a9xyz", Buffer.concat([Buffer.from([0x00, 0x1b, 0x15, 0xc7]), Buffer.from(CLIP_LOCATION, "latin1")]))
  const udta = atom("udta", xyz)
  let offset = 0
  while (offset + 8 <= mp4.length) {
    const size = mp4.readUInt32BE(offset)
    const type = mp4.toString("latin1", offset + 4, offset + 8)
    if (type === "moov") {
      const moov = Buffer.concat([mp4.subarray(offset, offset + size), udta])
      moov.writeUInt32BE(moov.length, 0)
      return Buffer.concat([mp4.subarray(0, offset), moov, mp4.subarray(offset + size)])
    }
    if (size < 8) break
    offset += size
  }
  throw new Error("녹화한 영상에 moov가 없다")
}

const PLACE = ".bb .place-view .nights"
const LIST = ".bb .side .nights"

/** 브라우저 시계(녹화한 시각)에서 흐른 만큼의 지금. 흉내 낸 서버가 후기를 남긴 시각으로 쓴다 */
const startedAt = Date.now()
const tapeNow = () => new Date(tape.recordedAt.getTime() + (Date.now() - startedAt))

/** 녹화한 시각의 "오늘 밤". 앱처럼 새벽 4시 전이면 전날이다 */
function tapeTonight() {
  const kst = new Date(tape.recordedAt.getTime() + 9 * 3600_000)
  if (kst.getUTCHours() < 4) kst.setUTCDate(kst.getUTCDate() - 1)
  return kst.toISOString().slice(0, 10)
}
function addDays(date, days) {
  const day = new Date(`${date}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}

/**
 * 공유 버튼이 넘긴 주소와 그 길(`share`는 공유 창, `copy`는 복사)을 남긴다. `native`면 공유 창이 있는 브라우저처럼 꾸민다.
 * PC의 Edge와 Chrome에도 공유 창이 있어서, 넓은 화면도 공유 창이 있는 채로 복사하는지 본다
 */
async function captureShare(context, native) {
  await context.addInitScript((hasShare) => {
    window.__shared = null
    window.__sharedVia = null
    window.__copied = null
    if (hasShare) {
      navigator.share = async (data) => {
        window.__shared = data.url
        window.__sharedVia = "share"
      }
    } else {
      Object.defineProperty(navigator, "share", { value: undefined, configurable: true })
    }
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          window.__copied = text
          window.__shared = text.match(/https?:\/\/\S+/)?.[0] ?? null
          window.__sharedVia = "copy"
        },
      },
      configurable: true,
    })
  }, native)
}
/**
 * 실제 백엔드가 고른 명소(서버가 그린 현상 페이지와 이번 주말의 줄)를 앱이 이어받을 때의 응답. 녹화본에는 그 명소가 없으므로
 * 녹화한 명소 13(제천 덕주산성)의 이번 주와 달력을 그 명소의 번호, 이름, 좌표로 바꿔 답한다. 좌표는 서버가 그린 명소 페이지의
 * 구조화 데이터에서 읽는다. 좌표를 바꾸지 않으면 앱이 녹화본 목록의 명소 13과 같은 곳으로 알아본다
 */
async function weekAs(context, spotId, name) {
  const cors = { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" }
  const html = await (await context.request.get(`${BASE}/s/${spotId}`)).text()
  const ld = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)
  const geo = ld ? JSON.parse(ld[1]).geo : null
  if (!geo) return
  const lat = geo.latitude.toFixed(5)
  const lon = geo.longitude.toFixed(5)
  const responses = JSON.parse(readFileSync("scripts/fixtures/scenarios-api.json", "utf8")).responses
  const taped = (key) => JSON.parse(fromTape(responses, key).body)
  const moved = (body) => {
    for (const place of body.data.places ?? [body.data]) Object.assign(place, { latitude: geo.latitude, longitude: geo.longitude })
    return body
  }
  const week = moved(taped("GET /api/v1/recommendations/week?spotId=13&minClearHours=3&preferBefore=02%3A00"))
  Object.assign(week.data.places[0], { id: spotId, spotId, ...(name ? { name } : {}) })
  const weekAt = moved(taped("GET /api/v1/recommendations/week?lat=36.86206&lon=128.09643&minClearHours=3&preferBefore=02%3A00"))
  const moon = moved(taped("GET /api/v1/recommendations/moon?lat=36.86206&lon=128.09643"))
  await context.route(new RegExp(`/api/v1/recommendations/week\\?spotId=${spotId}&`), (route) => route.fulfill({ json: week, headers: cors }))
  await context.route(new RegExp(`/api/v1/recommendations/week\\?lat=${lat}&lon=${lon}&`), (route) => route.fulfill({ json: weekAt, headers: cors }))
  await context.route(new RegExp(`/api/v1/recommendations/moon\\?lat=${lat}&lon=${lon}$`), (route) => route.fulfill({ json: moon, headers: cors }))
}

/** 장소 화면의 이름이 `name`이 될 때까지 기다린다 */
const waitHero = (page, name) =>
  page.waitForFunction((expected) => document.querySelector(".bb .tonight .sky-text h1")?.textContent?.trim() === expected, name, { timeout: 60_000 }).catch(() => {})

/**
 * 명소가 아닌 자리(검색한 정천면망향의광장)를 북마크하는 흐름의 가짜 서버. 북마크 API와 그 북마크가 든 추천, 내 장소의 이번 주,
 * 지명 검색을 흉내 낸다. `bookmarks`는 서버에 저장된 북마크 배열이라 시나리오가 그대로 들여다본다.
 * `conflictWithin`(m)을 주면 그 거리 안의 CUSTOM 저장을 409로 막고, `hideFromMine`이면 내 장소의 이번 주에 북마크를 싣지 않는다
 * (다른 기기에서 막 저장해 화면이 아직 모르는 경우).
 */
function fakeCustomPlace({ spot, bookmarks, conflictWithin = null, hideFromMine = false }) {
  const stats = { posts: 0, mine: 0 }
  const cors = {
    "access-control-allow-origin": BASE,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  }
  const ok = (route, data) =>
    route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ success: true, status: 200, message: "scenarios", data }) })
  const responses = JSON.parse(readFileSync("scripts/fixtures/scenarios-api.json", "utf8")).responses
  const taped = (key) => {
    const saved = fromTape(responses, key)
    return saved ? JSON.parse(saved.body).data : null
  }
  const week = taped("GET /api/v1/recommendations/week?lat=36.43360&lon=126.35600&minClearHours=3&preferBefore=02%3A00").places[0]
  /** 그 밤의 추천에 북마크한 곳을 더한다. 서버처럼 직접 고른 위치의 북마크에는 spotId가 없다 */
  const withBookmarks = (night, bookmarks) => {
    const sample = night.places[0]
    const weekNight = week.nights.find((item) => item.date === night.date) ?? week.nights[0]
    const added = bookmarks.map((bookmark) => ({
      type: "BOOKMARK",
      id: bookmark.bookmarkId,
      name: bookmark.name,
      address: bookmark.address,
      latitude: bookmark.latitude,
      longitude: bookmark.longitude,
      level: weekNight.level,
      pattern: weekNight.pattern,
      notes: weekNight.notes,
      bestWindow: weekNight.bestWindow,
      travel: sample.travel,
      skyBrightness: week.skyBrightness,
      skyClass: week.skyClass,
      skyRank: week.skyRank,
      moonBrightness: weekNight.moonBrightness,
      moon: weekNight.moon,
      forecastSource: "OPEN_METEO",
      forecastIssuedAt: sample.forecastIssuedAt,
      hours: weekNight.hours,
    }))
    // 1위는 녹화본의 명소로 둔다. 새로 고쳤을 때 1위로 돌아가 버리면 이름이 달라 알 수 있다
    return { ...night, places: [night.places[0], ...added, ...night.places.slice(1)] }
  }
  const setup = async (context) => {
    await fakePickApis(context)
    await context.route("**/api/v1/bookmarks**", (route) => {
      const request = route.request()
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      if (request.method() === "POST") {
        const body = request.postDataJSON()
        stats.posts++
        // 지금의 백엔드처럼 50m 안에 직접 고른 위치의 북마크가 있으면 409로 막는다. 끄면 예전 백엔드처럼 몇 번이든 받는다
        const near = conflictWithin !== null && body.type === "CUSTOM" && bookmarks.some((item) => item.type === "CUSTOM" && metersBetween(item, body) <= conflictWithin)
        if (near) {
          return route.fulfill({ status: 409, contentType: "application/json", headers: cors, body: JSON.stringify({ success: false, status: 409, message: "이미 해당 명소는 북마크 되어있습니다." }) })
        }
        const saved = { bookmarkId: 501 + bookmarks.length, type: body.type, spotId: null, name: body.name, address: body.address, latitude: body.latitude, longitude: body.longitude, memo: null, alertEnabled: true }
        bookmarks.push(saved)
        return ok(route, saved)
      }
      // 그곳의 좋은 밤 알림을 켜고 끈다(PUT /api/v1/bookmarks/{id}/alert)
      const alert = request.method() === "PUT" && new URL(request.url()).pathname.match(/\/bookmarks\/(\d+)\/alert$/)
      if (alert) {
        const bookmark = bookmarks.find((item) => item.bookmarkId === Number(alert[1]))
        if (!bookmark) return route.fulfill({ status: 404, contentType: "application/json", headers: cors, body: JSON.stringify({ success: false, status: 404, message: "해당 ID의 북마크 데이터를 찾을 수 없습니다." }) })
        bookmark.alertEnabled = request.postDataJSON().enabled
        return ok(route, bookmark)
      }
      return ok(route, bookmarks)
    })
    await context.route(/\/api\/v1\/geocode\/search\?/, (route) =>
      ok(route, [{ name: spot.name, address: spot.address, latitude: spot.lat, longitude: spot.lon, source: "KAKAO" }]),
    )
    await context.route("**/api/v1/recommendations/**", (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const key = `GET ${url.pathname}${url.search}`
      if (request.method() !== "GET" || !responses[key]) return route.fallback()
      if (url.pathname === "/api/v1/recommendations/week/mine") {
        stats.mine++
        const mine = taped(key)
        const places = (hideFromMine ? [] : bookmarks).map((bookmark) => ({
          ...week,
          type: "BOOKMARK",
          id: bookmark.bookmarkId,
          name: bookmark.name,
          address: bookmark.address,
          latitude: bookmark.latitude,
          longitude: bookmark.longitude,
        }))
        return ok(route, { ...mine, places })
      }
      if (url.pathname === "/api/v1/recommendations/tonight" || url.pathname.startsWith("/api/v1/recommendations/nights/")) {
        const night = taped(key)
        // 녹화하지 않은 밤을 미리 받으려는 요청이다. 실패해도 화면은 그 밤을 고를 때 다시 받는다
        if (!night) return route.fulfill(BRIEF_MISS(cors))
        return ok(route, withBookmarks(night, hideFromMine ? [] : bookmarks))
      }
      return route.fallback()
    })
  }
  return { setup, stats }
}

/** 두 좌표({latitude, longitude}) 사이의 대권 거리(m) */
function metersBetween(a, b) {
  const rad = (deg) => (deg * Math.PI) / 180
  const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)))
}

const scenarios = {
  /** 시트는 뒤로 가기로 닫히고, 닫은 뒤에는 뒤로 가기가 헛돌지 않는다 */
  async back(browser, kind) {
    const { context, page, errors } = await open(browser, kind)
    await page.getByRole("button", { name: "별 사진 찍는 법" }).first().click()
    await page.waitForSelector(".bb .sheet")
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0 && page.url().startsWith(BASE), "뒤로 가기는 시트만 닫고 사이트에 남는다")

    await page.locator(".bb .sec-link").click()
    await page.waitForSelector(".bb .sheet")
    await page.locator(".bb .sheet .x-btn").click()
    await settle(page, 600)
    await page.goBack()
    await settle(page, 600)
    check(page.url() === "about:blank", "X로 닫은 뒤의 뒤로 가기는 사이트를 떠난다(쌓아 둔 기록이 남지 않는다)")
    await page.goForward()
    await page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
    await settle(page, 1500)

    const top = await heroName(page)
    const row = page.locator(".bb .side .row").nth(1)
    const rowName = (await row.locator(".row-name").innerText()).split("\n")[0].trim()
    await row.click()
    await settle(page)
    await page.locator(".bb .sec-link").click()
    await page.waitForSelector(".bb .sheet")
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0 && (await heroName(page)) === rowName, `장소 화면 위의 시트는 뒤로 가기 한 번에 시트만 닫힌다 (${rowName})`)
    await page.goBack()
    await settle(page)
    check((await heroName(page)) === top, `한 번 더 뒤로 가면 장소 화면이 닫히고 1위 "${top}"로 돌아온다`)

    // 장소 화면 위 달력에서 예보가 있는 밤으로 가면 시트와 장소 화면이 함께 닫히고 기록도 함께 되돌린다
    await page.locator(".bb .side .row").nth(1).click()
    await settle(page)
    await page.locator(".bb .sec-link").click()
    await page.waitForSelector(".bb .mc-grid")
    await page.locator(".bb .mc-grid button").nth(1).click()
    await page.getByRole("button", { name: "이날 밤 예보 보기" }).click()
    await settle(page)
    check((await sheetCount(page)) === 0, "달력에서 밤을 고르면 시트가 닫힌다")
    await page.goBack()
    await settle(page, 600)
    check(page.url() === "about:blank", "그 뒤의 뒤로 가기는 사이트를 떠난다(시트와 장소 화면의 기록을 한 번에 되돌렸다)")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * MCP 서버가 나눠 준 `?ref=mcp` 주소로 들어오면 백엔드에 방문을 한 번 알린다. 새로 고쳐도 다시 알리지 않고, `ref`가 없거나
   * 모르는 값이면 알리지 않으며, 주소창의 `ref`는 그대로 둔다. 백엔드는 브라우저 안에서 흉내 내고 요청만 모은다
   */
  async visitRef(browser, kind) {
    const visits = []
    const record = (context) =>
      context.route("**/api/v1/visits", (route) => {
        const request = route.request()
        const headers = { "access-control-allow-origin": BASE, "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST" }
        if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers })
        visits.push({ body: request.postDataJSON(), credentials: request.headers()["cookie"] ?? null })
        return route.fulfill({ status: 202, headers, contentType: "application/json", body: JSON.stringify({ success: true, status: 202, message: "ok", data: null }) })
      })
    const visit = async (path) => {
      visits.length = 0
      const opened = await open(browser, kind, { path, setup: record })
      await settle(opened.page, 1000)
      return opened
    }

    const spot = await visit("/s/13/2026-11-29?ref=mcp")
    check(visits.length === 1, `?ref=mcp 명소 주소는 방문을 한 번 알린다 (${visits.length}번)`)
    check(JSON.stringify(visits[0]?.body) === JSON.stringify({ source: "mcp", landing: "SPOT" }), `명소 주소의 본문: ${JSON.stringify(visits[0]?.body)}`)
    check(visits[0]?.credentials === null, "방문을 알릴 때 쿠키를 싣지 않는다")
    check(spot.page.url() === `${BASE}/s/13/2026-11-29?ref=mcp`, `주소창의 ref는 그대로다: ${spot.page.url()}`)
    visits.length = 0
    await spot.page.reload({ waitUntil: "domcontentloaded" })
    await spot.page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
    await settle(spot.page, 1000)
    check(visits.length === 0, `같은 탭에서 새로 고치면 다시 알리지 않는다 (${visits.length}번)`)
    check(spot.errors.length === 0, `콘솔 오류가 없다 ${spot.errors.join(" / ")}`)
    await spot.context.close()

    const place = await visit("/at/36.4336,126.356/2026-11-29?ref=mcp")
    check(visits.length === 1 && visits[0].body.landing === "PLACE" && visits[0].body.source === "mcp", `좌표 주소는 PLACE로 알린다: ${JSON.stringify(visits.map((v) => v.body))}`)
    await place.context.close()

    const home = await visit("/?ref=mcp")
    check(visits.length === 1 && visits[0].body.landing === "HOME" && visits[0].body.source === "mcp", `홈 주소는 HOME으로 알린다: ${JSON.stringify(visits.map((v) => v.body))}`)
    await home.context.close()

    const plain = await visit("/s/13/2026-11-29")
    check(visits.length === 0, `ref가 없으면 알리지 않는다 (${visits.length}번)`)
    await plain.context.close()

    const unknown = await visit("/s/13/2026-11-29?ref=other")
    check(visits.length === 0, `모르는 ref는 알리지 않는다 (${visits.length}번)`)
    await unknown.context.close()
  },

  /**
   * 화면에서 일어난 일을 이름으로 센다(lib/tonight/usage-events.ts). 공유 주소로 들어와 장소 화면이 뜨면 PLACE_OPEN, 다른 밤을
   * 고르면 NIGHT_CHANGE, 길찾기를 누르면 DIRECTIONS, 공유하면 SHARE, 로그인 창을 열면 LOGIN_OPEN이 한 번씩 간다. 같은 탭에서
   * 다시 해도(새로 고쳐도) 다시 보내지 않는다. 다른 밤으로 옮기면 주소창의 ref는 떨어진다
   */
  async usageEvents(browser, kind) {
    const posted = []
    const visits = []
    const record = async (context) => {
      await captureShare(context, true)
      await context.route(/\/api\/v1\/(events|visits)$/, (route) => {
        const request = route.request()
        const headers = { "access-control-allow-origin": BASE, "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST" }
        if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers })
        const body = request.postDataJSON()
        if (request.url().endsWith("/events")) posted.push(body.name)
        else visits.push(body.source)
        return route.fulfill({ status: 200, headers, contentType: "application/json", body: '{"success":true,"status":200,"message":"ok","data":null}' })
      })
      // 길찾기는 카카오맵을 새 창으로 연다. 바깥에 나가지 않게 막는다
      await context.route("https://map.kakao.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<p>kakao</p>" }))
    }
    const { context, page, errors } = await open(browser, kind, { path: "/s/13/2026-11-29?ref=share", setup: record })
    await waitHero(page, "제천 덕주산성")
    await settle(page, 800)
    check(JSON.stringify(visits) === JSON.stringify(["share"]), `ref=share로 들어온 방문을 공유로 센다: ${JSON.stringify(visits)}`)
    check(JSON.stringify(posted) === JSON.stringify(["PLACE_OPEN"]), `주소로 연 장소 화면을 센다: ${JSON.stringify(posted)}`)
    check(page.url() === `${BASE}/s/13/2026-11-29?ref=share`, `들어온 주소의 ref는 그대로다: ${page.url()}`)

    await page.locator(`${PLACE} button`).nth(3).click()
    await settle(page, 1500)
    check(page.url() === `${BASE}/s/13/2026-12-01`, `다른 밤으로 옮기면 주소창의 ref를 뗀다: ${page.url()}`)
    await page.locator(`${PLACE} button`).nth(2).click()
    await settle(page, 1500)
    check(posted.filter((name) => name === "NIGHT_CHANGE").length === 1, `다른 밤을 두 번 골라도 한 번만 보낸다: ${JSON.stringify(posted)}`)

    const directions = page.locator('.bb .place-view a[href^="https://map.kakao.com/link/to/"]').first()
    const popup = context.waitForEvent("page", { timeout: 5_000 }).catch(() => null)
    await directions.click()
    const opened = await popup
    if (opened) await opened.close()
    await page.getByRole("button", { name: "공유", exact: true }).first().click()
    await settle(page, 600)
    await page.getByRole("button", { name: "공유", exact: true }).first().click()
    await settle(page, 600)
    check(posted.includes("DIRECTIONS"), `길찾기를 센다: ${JSON.stringify(posted)}`)
    check(posted.filter((name) => name === "SHARE").length === 1, `두 번 공유해도 한 번만 보낸다: ${JSON.stringify(posted)}`)

    const before = posted.length
    await page.reload({ waitUntil: "domcontentloaded" })
    await page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
    await settle(page, 1500)
    await page.locator(`${PLACE} button`).nth(1).click()
    await settle(page, 1500)
    check(posted.length === before, `새로 고친 같은 탭에서는 다시 보내지 않는다: ${JSON.stringify(posted.slice(before))}`)
    check(visits.length === 1, `방문도 다시 세지 않는다: ${JSON.stringify(visits)}`)
    check(!posted.includes("LOGIN_OPEN") && !posted.includes("SAVE"), "하지 않은 일은 보내지 않는다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 공유 주소로 들어온다. 그 명소의 그 밤이 장소 화면에 뜨고, 뒤로 가면 사이트를 나가고, 장소 화면을 닫아도 목록은 그 밤에
   * 남는다. 장소 화면의 공유 버튼은 같은 주소를 넘긴다. 휴대폰은 공유 창을 열고, PC는 공유 창이 있어도 글과 주소를 복사한다
   */
  async share(browser, kind) {
    const touch = kind === "mobile"
    const { context, page, errors } = await open(browser, kind, {
      path: "/s/13/2026-11-29",
      setup: (context) => captureShare(context, true),
    })
    await waitHero(page, "제천 덕주산성")
    check((await heroName(page)) === "제천 덕주산성", `주소의 명소가 장소 화면에 뜬다: ${await heroName(page)}`)
    check((await pressedNight(page, PLACE)) === "내일 밤", `장소 화면은 주소의 밤이다: ${await pressedNight(page, PLACE)}`)
    check((await pressedNight(page, LIST)) === "내일 밤", `목록도 주소의 밤이다: ${await pressedNight(page, LIST)}`)
    check(page.url() === `${BASE}/s/13/2026-11-29`, "들어온 주소는 그대로다")

    await page.getByRole("button", { name: "공유", exact: true }).first().click()
    await settle(page, 600)
    const shared = await page.evaluate(() => window.__shared)
    check(shared === `${BASE}/s/13/2026-11-29?ref=share`, `공유 버튼은 이 명소의 이 밤 주소에 ref=share를 붙여 넘긴다: ${shared}`)
    const via = await page.evaluate(() => window.__sharedVia)
    if (touch) {
      check(via === "share", `휴대폰은 공유 창을 연다: ${via}`)
    } else {
      // 버그: PC에서도 윈도의 공유 창이 떠서, 링크 하나 복사하는 데 창을 한 번 더 거쳐야 했다
      check(via === "copy", `PC는 공유 창이 있어도 열지 않고 복사한다: ${via}`)
      const copied = await page.evaluate(() => window.__copied)
      check(copied === `제천 덕주산성 · 내일 밤 별 보기 어때요?\n${BASE}/s/13/2026-11-29?ref=share`, `글과 주소를 함께 복사한다: ${copied}`)
      check(await page.getByText("링크를 복사했어요").first().isVisible(), "복사했다고 알린다")
    }

    // 다른 밤을 골라 공유하면 그 밤의 주소다
    await page.locator(`${PLACE} button`).nth(3).click()
    await settle(page, 1500)
    await page.getByRole("button", { name: "공유", exact: true }).first().click()
    await settle(page, 600)
    const later = await page.evaluate(() => window.__shared)
    check(later === `${BASE}/s/13/2026-12-01?ref=share`, `다른 밤을 고르고 공유하면 그 밤의 주소다: ${later}`)
    // 버그: 화면 안에서 밤을 바꿔도 주소창은 들어온 밤에 머물러, 보고 있는 밤과 주소가 달랐다
    check(page.url() === `${BASE}/s/13/2026-12-01`, `밤을 바꾸면 주소창도 그 밤을 따라간다: ${page.url()}`)

    // 장소 화면을 닫으면(그 밤의 1위를 누르면) 목록은 그대로 주소의 밤이고, 주소창은 그 밤의 1위다
    const top = (await page.locator(".bb .side .row").first().locator(".row-name").innerText()).split("\n")[0].trim()
    await page.locator(".bb .side .row").first().click()
    await settle(page)
    check((await heroName(page)) === top, `닫으면 그 밤의 1위 "${top}"가 뜬다: ${await heroName(page)}`)
    check((await pressedNight(page, LIST)) === "내일 밤", `닫아도 목록은 주소의 밤이다: ${await pressedNight(page, LIST)}`)
    check(/\/(s|at)\/[^/]+\/2026-11-29$/.test(page.url()), `주소창은 그 밤의 1위다: ${page.url()}`)
    // 오늘 밤으로 돌아오면 첫 화면이라 주소도 첫 화면이다
    await page.locator(`${LIST} button`).first().click()
    await settle(page, 1500)
    check(page.url() === `${BASE}/`, `오늘 밤의 첫 화면은 주소도 첫 화면이다: ${page.url()}`)
    await page.goBack()
    await settle(page, 600)
    check(page.url() === "about:blank", "주소로 들어온 화면에서 뒤로 가면 사이트를 나간다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 첫 화면에서 장소를 열면 주소창이 그 장소와 밤이 되고, 그 주소를 새로 고쳐도 같은 장소의 같은 밤이 뜬다 */
  async addressFollows(browser, kind) {
    const { context, page, errors } = await open(browser, kind)
    // 새로 고칠 때 받는 그 명소의 이번 주가 녹화본에 있는 곳을 연다
    const name = "제천 덕주산성"
    await page.locator(".bb .row").first().waitFor({ timeout: 60_000 })
    // 좁은 화면은 목록을 몇 곳만 보여 주므로 편다
    const more = page.locator(".bb .showmore:visible")
    if (await more.count()) await more.first().click()
    const row = page.locator(".bb .row:visible", { hasText: name }).first()
    await row.waitFor({ timeout: 10_000 })
    check(page.url() === `${BASE}/`, `첫 화면의 주소는 그대로다: ${page.url()}`)
    await row.click()
    await settle(page)
    check((await heroName(page)) === name, `누른 곳이 장소 화면에 뜬다: ${await heroName(page)}`)
    const opened = page.url()
    check(/\/(s|at)\/[^/]+\/\d{4}-\d{2}-\d{2}$/.test(opened), `주소창이 그 장소와 밤이 된다: ${opened}`)
    await page.locator(`${PLACE} button`).nth(2).click()
    await settle(page, 1500)
    const night = await pressedNight(page, PLACE)
    const moved = page.url()
    check(moved !== opened && moved.startsWith(opened.replace(/\d{4}-\d{2}-\d{2}$/, "")), `밤을 고르면 주소의 날짜만 바뀐다: ${moved}`)
    await page.reload()
    await waitHero(page, name)
    await placeNightsSettled(page)
    check((await heroName(page)) === name, `새로 고쳐도 같은 장소다: ${await heroName(page)}`)
    check((await pressedNight(page, PLACE)) === night, `새로 고쳐도 같은 밤이다: ${await pressedNight(page, PLACE)}`)
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 명소 모음(`/spots`)에서 명소를 누르면 그 명소의 오늘 밤이 장소 화면에 뜬다. 명소 모음은 서버가 그리는 페이지라 링크로
   * 넘어가고, 명소 페이지는 서버가 그린 장소 화면을 앱이 이어받는다. 이어받은 뒤에는 주소창이 오늘 밤의 주소가 된다.
   * 서버는 녹화본이 아니라 실제 백엔드에 묻고, 브라우저는 녹화한 시각이라 서버가 그린 밤과 앱의 밤은 다를 수 있다
   */
  async spotsIndex(browser, kind) {
    const { context, page, errors } = await open(browser, kind, { path: "/spots", ready: ".bb.spots-page .row", placeView: false })
    const groups = await page.locator(".bb.spots-page section h2").allInnerTexts()
    check(groups.length >= 3 && groups.includes("강원"), `명소를 시도별로 묶는다: ${groups.join(", ")}`)
    check((await page.locator('.bb.spots-page a.home-link[href="/"]').count()) === 1, "머리의 로고로 첫 화면에 돌아간다")
    const link = page.locator('.bb.spots-page a.row[href="/s/13"]')
    check((await link.locator(".row-name").innerText()).trim() === "제천 덕주산성", "명소 줄은 그 명소 주소로 잇는다")
    await link.click()
    await page.waitForURL(`${BASE}/s/13**`, { timeout: 30_000 })
    await waitHero(page, "제천 덕주산성")
    check((await heroName(page)) === "제천 덕주산성", `누른 명소가 장소 화면에 뜬다: ${await heroName(page)}`)
    // 앱이 이어받으면 주소창이 그 명소의 오늘 밤 주소로 바뀐다
    const tonight = tapeTonight()
    await page.waitForURL(`${BASE}/s/13/${tonight}`, { timeout: 60_000 }).catch(() => {})
    check(page.url() === `${BASE}/s/13/${tonight}`, `앱이 이어받으면 주소창은 오늘 밤의 그 명소다: ${page.url()}`)
    await settle(page)
    check((await pressedNight(page, PLACE)) === "오늘 밤", `장소 화면은 오늘 밤이다: ${await pressedNight(page, PLACE)}`)
    check((await page.locator(".bb .place-view").count()) === 1, "장소 화면은 하나만 있다")
    await page.goBack()
    await page.waitForSelector(".bb.spots-page .row", { timeout: 30_000 })
    check(page.url() === `${BASE}/spots`, `뒤로 가면 명소 모음으로 돌아온다: ${page.url()}`)
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 천문 현상 모음에서 첫 현상의 페이지로 가고, 거기서 앱으로 들어간다. 그 밤이 예보 안이면 "그 밤 후보 모두 보기"로 그 밤의
   * 1위 장소 화면을, 예보 밖이면 하늘이 어두운 곳의 첫 줄로 그 명소를 연다. 두 페이지의 서버 쪽은 녹화본이 아니라 실제 백엔드와
   * 실제 시계로 그리므로 어느 쪽일지, 어느 명소일지는 그날에 달렸다. 그래서 고른 명소의 이번 주는 녹화본의 명소 13을 그 명소의
   * 번호와 이름으로 바꿔 답하고, 장소 화면이 그 이름으로 뜨는지와 주소가 그 명소인지만 본다.
   */
  async eventPages(browser, kind) {
    const { context, page, errors } = await open(browser, kind, { path: "/events", ready: ".bb.events-page h1", placeView: false })
    check((await page.locator(".bb.events-page h1").innerText()).trim() === "천문 현상", "현상 모음이 열린다")
    for (const href of ["/", "/spots", "/weekend"]) {
      check((await page.locator(`.bb.events-page .seo-nav a[href="${href}"]`).count()) === 1, `아래 링크 줄이 ${href}로 잇는다`)
    }
    const rows = page.locator(".bb.events-page a.row")
    if ((await rows.count()) === 0) {
      check((await page.locator(".bb.events-page .calm").count()) === 1, "다가오는 현상이 없으면 그렇다고 적는다")
      await context.close()
      return
    }
    const eventName = (await rows.first().locator(".row-name").innerText()).trim()
    await rows.first().click()
    await page.waitForURL(/\/events\/[^/]+$/, { timeout: 60_000 })
    await page.waitForSelector(".bb.event-page h1")
    check((await page.locator(".bb.event-page h1").innerText()).trim() === eventName, `누른 현상의 페이지가 열린다: ${eventName}`)
    check((await page.locator(".bb.event-page .ev-facts li").count()) >= 2, "현상 페이지에 언제와 얼마나가 적혀 있다")
    const go = page.locator(".bb.event-page .ev-go")
    const forecast = (await go.count()) > 0
    const firstRow = page.locator(".bb.event-page .ev-section a.row").first()
    const hasRow = (await firstRow.count()) > 0
    check(forecast || hasRow, `그 밤의 후보나 하늘이 어두운 곳으로 가는 길이 있다(${forecast ? "예보 안" : "예보 밖"})`)
    if (!forecast && !hasRow) {
      await context.close()
      return
    }
    const link = forecast ? go : firstRow
    const href = await link.getAttribute("href")
    const spotId = Number(/^\/s\/(\d+)/.exec(href ?? "")?.[1])
    check(Number.isInteger(spotId), `앱으로 가는 길은 명소 주소다: ${href}`)
    if (forecast) check(/^\/s\/\d+\/\d{4}-\d{2}-\d{2}$/.test(href ?? ""), `예보 안이면 그 밤의 주소다: ${href}`)
    // 예보 안에서 "모두 보기"는 첫 줄의 명소다. 맑을 곳이 없는 밤이면 이름을 모르므로 장소 화면이 뜨는지만 본다
    const name = hasRow ? (await firstRow.locator(".row-name").innerText()).trim() : null
    await weekAs(context, spotId, name)
    await link.click()
    await page.waitForURL(new RegExp(`/s/${spotId}(/|$)`), { timeout: 60_000 })
    if (name) {
      await waitHero(page, name)
      check((await heroName(page)) === name, `그 명소의 장소 화면이 뜬다: ${await heroName(page).catch(() => "")}`)
    } else {
      await page.waitForSelector(".bb .place-view", { timeout: 60_000 })
    }
    // 앱이 이어받으면 주소창은 녹화한 날의 밤으로 바뀐다(실제 날짜의 밤은 녹화본의 일곱 밤 밖이라 오늘 밤을 연다)
    await page.waitForURL(new RegExp(`/s/${spotId}/\\d{4}-\\d{2}-\\d{2}$`), { timeout: 60_000 }).catch(() => {})
    check(page.url().startsWith(`${BASE}/s/${spotId}/`), `앱이 그 명소를 이어받는다: ${page.url()}`)
    check((await page.locator(".bb .place-view").count()) === 1, "장소 화면은 하나만 있다")
    await page.goBack()
    await page.waitForSelector(".bb.event-page h1", { timeout: 30_000 })
    check(/\/events\/[^/]+$/.test(page.url()), `뒤로 가면 현상 페이지로 돌아온다: ${page.url()}`)
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 이번 주말에서 장소를 눌러 그 장소의 그 밤을 연다. 페이지의 서버 쪽은 실제 백엔드와 실제 시계로 그리므로, 두 밤이 금요일과
   * 토요일(토요일에 열면 토요일과 다음 금요일)인지와 누른 곳이 장소 화면에 뜨는지만 본다. 가볼 만한 곳이 없는 주말이면 그 사정을
   * 적었는지만 본다.
   */
  async weekendPage(browser, kind) {
    const { context, page, errors } = await open(browser, kind, { path: "/weekend", ready: ".bb.weekend-page h1", placeView: false })
    const nights = await page.locator(".bb.weekend-page .wk-night").evaluateAll((items) => items.map((item) => item.getAttribute("aria-label") ?? ""))
    check(nights.length === 2, `두 밤을 보여 준다: ${nights.join(", ")}`)
    const weekdays = nights.map((label) => /(금|토)요일 밤$/.exec(label)?.[1]).sort()
    check(weekdays.join("") === "금토", `금요일과 토요일 밤이다: ${nights.join(", ")}`)
    const row = page.locator(".bb.weekend-page a.row").first()
    if ((await row.count()) === 0) {
      check((await page.locator(".bb.weekend-page .wk-empty").count()) === 2, "가볼 만한 곳이 없으면 두 밤 모두 그 사정을 적는다")
      await context.close()
      return
    }
    const href = await row.getAttribute("href")
    const match = /^\/s\/(\d+)\/(\d{4}-\d{2}-\d{2})$/.exec(href ?? "")
    check(match !== null, `줄은 그 명소의 그 밤 주소다: ${href}`)
    const spotId = Number(match?.[1])
    const name = (await row.locator(".row-name").innerText()).trim()
    await weekAs(context, spotId, name)
    await row.click()
    await page.waitForURL(new RegExp(`/s/${spotId}(/|$)`), { timeout: 60_000 })
    await waitHero(page, name)
    check((await heroName(page)) === name, `누른 곳의 장소 화면이 뜬다: ${await heroName(page).catch(() => "")}`)
    await page.waitForURL(new RegExp(`/s/${spotId}/\\d{4}-\\d{2}-\\d{2}$`), { timeout: 60_000 }).catch(() => {})
    check(page.url().startsWith(`${BASE}/s/${spotId}/`), `앱이 그 명소를 이어받는다: ${page.url()}`)
    await page.goBack()
    await page.waitForSelector(".bb.weekend-page h1", { timeout: 30_000 })
    check(page.url() === `${BASE}/weekend`, `뒤로 가면 이번 주말로 돌아온다: ${page.url()}`)
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 별 보기 안내(`/guide`)에서 처음 가는 날 안내로 가고, 첫 절 끝의 "오늘 밤 추천"으로 앱에 들어가 첫 화면의 목록에 닿는다.
   * 안내는 백엔드에 묻지 않는 페이지라 그날의 예보와 상관없이 같다. 앱은 녹화본으로 답하므로 첫 화면의 1위도 늘 같다.
   * 돌아와서는 설정 아래에 안내로 가는 링크가 있는지 본다
   */
  async guidePages(browser, kind) {
    const { context, page, errors } = await open(browser, kind, { path: "/guide", ready: ".bb.guide-page h1", placeView: false })
    check((await page.locator(".bb.guide-page h1").innerText()).trim() === "별 보기 안내", "안내 모음이 열린다")
    const cards = page.locator(".bb.guide-page .gd-cards a")
    check((await cards.count()) >= 3, `안내가 셋 이상 있다: ${await cards.count()}`)
    for (const href of ["/", "/spots", "/weekend", "/events"]) {
      check((await page.locator(`.bb.guide-page .seo-nav a[href="${href}"]`).count()) === 1, `아래 링크 줄이 ${href}로 잇는다`)
    }
    // 안내마다 사진이 다 뜨고, 그림이 화면 옆으로 넘치지 않는다. 사진은 화면에 다가올 때 받으므로 끝까지 내려 본다.
    // AI 안내는 사진 없이 그린 그림만 쓴다. 갤럭시 안내를 마지막에 열어 두고 아래에서 별 궤적 영상을 본다
    for (const slug of ["first-night", "when-to-go", "phone-photo", "iphone", "ai", "galaxy"]) {
      await page.goto(`${BASE}/guide/${slug}`)
      await page.waitForSelector(".bb.guide-page h1")
      const height = await page.evaluate(() => document.documentElement.scrollHeight)
      for (let y = 0; y < height; y += 500) await page.evaluate((top) => window.scrollTo(0, top), y)
      await page.waitForFunction(() => [...document.images].every((image) => image.complete), null, { timeout: 30_000 }).catch(() => {})
      const images = await page.evaluate(() => [...document.querySelectorAll(".bb.guide-page img.gd-photo")].map((image) => ({ src: image.currentSrc, width: image.naturalWidth })))
      if (slug !== "ai") check(images.length >= 2, `${slug}: 사진이 있다 (${images.length}장)`)
      const broken = images.filter((image) => image.width === 0).map((image) => image.src)
      check(broken.length === 0, `${slug}: 사진이 모두 뜬다 ${broken.join(", ")}`)
      const figures = await page.locator(".bb.guide-page .gd-section .gd-lead-fig figure").count()
      const sectionCount = await page.locator(".bb.guide-page .gd-section").count()
      check(figures === sectionCount, `${slug}: 절마다 머리 그림이 있다 (${figures}/${sectionCount})`)
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      check(wide <= 0, `${slug}: 옆으로 넘치지 않는다 (${wide}px)`)
    }
    // 별 궤적 영상은 누르기 전에는 받지 않고, 누르면 돈다
    const clip = page.locator(".bb.guide-page video.gd-clip")
    check((await clip.count()) === 1, "갤럭시 안내에 별 궤적 영상이 있다")
    check((await clip.evaluate((video) => video.readyState)) === 0, "누르기 전에는 영상을 받지 않는다")
    const played = await clip.evaluate(async (video) => {
      await video.play()
      await new Promise((done) => setTimeout(done, 800))
      return video.currentTime
    })
    check(played > 0, `별 궤적 영상이 돈다 (${played}초)`)
    // 별 사진 안내의 갤럭시 절에서 갤럭시 안내로 가고, 거기서 프로 모드 값으로 돌아온다
    await page.goto(`${BASE}/guide/phone-photo`)
    await page.locator('.bb.guide-page #galaxy a.row[href="/guide/galaxy"]').click()
    await page.waitForURL(`${BASE}/guide/galaxy`, { timeout: 60_000 })
    check((await page.locator(".bb.guide-page h1").innerText()).trim() === "갤럭시로 별 사진 찍는 법", "별 사진 안내에서 갤럭시 안내로 간다")
    await page.locator('.bb.guide-page #models a.row[href="/guide/phone-photo#galaxy"]').click()
    await page.waitForURL(`${BASE}/guide/phone-photo#galaxy`, { timeout: 60_000 })
    check(await page.locator("#galaxy .guide-table").isVisible(), "프로 모드 줄은 ISO와 셔터 표가 있는 절로 간다")
    // 아이폰 절에서 아이폰 안내로 간다. 기종을 적은 절에는 만든 회사의 글이 새 창 링크로 있다
    await page.locator('.bb.guide-page #iphone a.row[href="/guide/iphone"]').click()
    await page.waitForURL(`${BASE}/guide/iphone`, { timeout: 60_000 })
    check((await page.locator(".bb.guide-page h1").innerText()).trim() === "아이폰으로 별 사진 찍는 법", "별 사진 안내에서 아이폰 안내로 간다")
    for (const [slug, host] of [["iphone", "apple.com"], ["galaxy", "samsung.com"]]) {
      await page.goto(`${BASE}/guide/${slug}`)
      const links = await page.locator(".bb.guide-page #models .gd-sources a").evaluateAll((items) => items.map((item) => ({ host: new URL(item.href).host, target: item.target })))
      check(links.length > 0 && links.every((link) => link.host.endsWith(host) && link.target === "_blank"), `${slug}: 기종 절에 ${host} 출처가 있다 (${links.length}개)`)
    }
    await page.goto(`${BASE}/guide`)
    await page.waitForSelector(".bb.guide-page h1")
    await page.locator('.bb.guide-page .gd-cards a[href="/guide/first-night"]').click()
    await page.waitForURL(`${BASE}/guide/first-night`, { timeout: 60_000 })
    await page.waitForSelector(".bb.guide-page h1")
    check((await page.locator(".bb.guide-page h1").innerText()).trim() === "처음 별 보러 간다면", "처음 가는 날 안내가 열린다")
    const sections = await page.locator(".bb.guide-page .gd-section h2").allInnerTexts()
    check(sections.length >= 7, `절이 정하는 순서대로 있다: ${sections.join(", ")}`)
    // 시트와 같은 글을 쓴다
    const text = (await page.locator(".bb.guide-page article").innerText()).replace(/\s+/g, " ")
    for (const word of ["참고만", "후기와 사진", "로드뷰", "돗자리", "미등", "빨간 셀로판"]) check(text.includes(word), `안내에 "${word}"가 있다`)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    check(overflow <= 0, `옆으로 넘치지 않는다 (${overflow}px)`)
    await page.locator('.bb.guide-page #clouds a.row[href="/"]').click()
    await page.waitForURL(`${BASE}/`, { timeout: 60_000 })
    await page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
    await placeNightsSettled(page)
    check((await heroName(page)) === "평창 육백마지기", `첫 화면의 가장 좋은 곳이 뜬다: ${await heroName(page)}`)
    check((await page.locator(".bb .side .row.ranked").count()) > 0, "첫 화면에 그 밤 후보 목록이 있다")
    // 첫 화면에도 안내 칸들이 있다. 넓은 화면은 장소 카드 아래, 좁은 화면은 후보 목록 아래 한 곳에만 둔다
    const homeGuides = page.locator(".bb .guide-links")
    check((await homeGuides.count()) === 1, `첫 화면에 별 보기 안내가 한 번 있다: ${await homeGuides.count()}`)
    check((await page.locator(kind === "mobile" ? ".bb .side .guide-links" : ".bb main .guide-links").count()) === 1, "안내가 화면 폭에 맞는 자리에 있다")
    await homeGuides.scrollIntoViewIfNeeded()
    await page.waitForFunction(() => [...document.querySelectorAll(".bb .guide-links img")].slice(0, 2).every((image) => image.naturalWidth > 0), null, { timeout: 15_000 }).catch(() => {})
    const homePhotos = await homeGuides.locator("img").evaluateAll((images) => images.slice(0, 2).every((image) => image.naturalWidth > 0))
    check(homePhotos, "첫 화면의 안내 사진이 뜬다")
    await homeGuides.locator('a[href="/guide/when-to-go"]').click()
    await page.waitForURL(`${BASE}/guide/when-to-go`, { timeout: 60_000 })
    check((await page.locator(".bb.guide-page h1").innerText()).trim() === "별 보기 좋은 날 고르는 법", "안내 칸을 누르면 그 안내가 열린다")
    await page.goBack()
    await page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
    await placeNightsSettled(page)
    const settings = await openSettings(page)
    check((await settings.locator('a.set-link[href="/guide"]').count()) === 1, "설정 아래에 별 보기 안내로 가는 링크가 있다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * AI 안내(`/guide/ai`)의 복사 단추. 누르면 클립보드에 연결 주소가 들어가고 단추 이름이 잠깐 "복사했어요"로 바뀌었다가 돌아온다.
   * Claude Code 명령의 단추는 키보드로 누른다. 스크립트 없이 받은 HTML에도 주소가 글로 있어서 골라 복사할 수 있다.
   * 안내 모음과 첫 화면의 안내 칸에서도 이 안내로 갈 수 있다
   */
  async guideAiCopy(browser, kind) {
    const MCP = "https://api.byeolbolil.com/mcp"
    const { context, page, errors } = await open(browser, kind, { path: "/guide", ready: ".bb.guide-page h1", placeView: false })
    // 이 주소에 권한을 다시 주면 앞서 준 권한을 덮으므로 위치와 알림도 함께 준다
    await context.grantPermissions(["geolocation", "notifications", "clipboard-read", "clipboard-write"], { origin: BASE })
    await page.locator('.bb.guide-page .gd-cards a[href="/guide/ai"]').click()
    await page.waitForURL(`${BASE}/guide/ai`, { timeout: 60_000 })
    await page.waitForSelector(".bb.guide-page h1")
    check((await page.locator(".bb.guide-page h1").innerText()).trim() === "AI에게 별 보러 갈 곳 물어보기", "안내 모음에서 AI 안내가 열린다")
    const address = page.locator(".bb.guide-page #address .gd-copy")
    check((await address.locator("code").innerText()).trim() === MCP, "연결 주소가 글로 적혀 있다")
    const copyAddress = address.getByRole("button")
    await copyAddress.waitFor({ timeout: 30_000 })
    check((await copyAddress.innerText()).trim() === "주소 복사", "복사 단추의 이름이 주소 복사다")
    await page.evaluate(() => navigator.clipboard.writeText(""))
    await copyAddress.click()
    const label = () => copyAddress.innerText().then((text) => text.trim())
    await page.waitForFunction((node) => node.textContent.trim() === "복사했어요", await copyAddress.elementHandle(), { timeout: 5_000 }).catch(() => {})
    check((await label()) === "복사했어요", `누르면 단추 이름이 바뀐다: ${await label()}`)
    check((await page.evaluate(() => navigator.clipboard.readText())) === MCP, "클립보드에 연결 주소가 들어간다")
    await page.waitForFunction((node) => node.textContent.trim() === "주소 복사", await copyAddress.elementHandle(), { timeout: 10_000 }).catch(() => {})
    check((await label()) === "주소 복사", `잠시 뒤 단추 이름이 돌아온다: ${await label()}`)
    // 키보드로 누른다
    const copyCommand = page.locator(".bb.guide-page #claude .gd-copy").getByRole("button")
    await copyCommand.focus()
    await page.keyboard.press("Enter")
    await page.waitForFunction((node) => node.textContent.trim() === "복사했어요", await copyCommand.elementHandle(), { timeout: 5_000 }).catch(() => {})
    check((await page.evaluate(() => navigator.clipboard.readText())) === `claude mcp add --transport http byeolbolil ${MCP}`, "키보드로 누르면 명령이 복사된다")
    const html = await (await page.request.get(`${BASE}/guide/ai`)).text()
    check(html.includes(`>${MCP}</code>`), "스크립트 없이 받은 HTML에도 주소가 글로 있다")
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    check(overflow <= 0, `옆으로 넘치지 않는다 (${overflow}px)`)
    // 첫 화면의 안내 칸에도 AI 안내가 있다
    await page.goto(`${BASE}/`)
    await page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
    await placeNightsSettled(page)
    const homeLink = page.locator('.bb .guide-links a[href="/guide/ai"]')
    check((await homeLink.count()) === 1, "첫 화면의 안내 칸에 AI 안내가 있다")
    check((await homeLink.locator("svg.gd-thumb").count()) === 1, "사진 대신 그림이 있다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 지난 밤의 주소, 없는 명소의 주소, 좌표 주소 */
  async shareFallback(browser, kind) {
    {
      const { context, page, errors } = await open(browser, kind, { path: "/s/13/2026-11-20" })
      await waitHero(page, "제천 덕주산성")
      check((await heroName(page)) === "제천 덕주산성", "지난 밤의 주소도 그 명소를 띄운다")
      check((await pressedNight(page, PLACE)) === "오늘 밤", `지난 밤의 주소는 오늘 밤을 연다: ${await pressedNight(page, PLACE)}`)
      await page.goBack()
      await settle(page, 600)
      check(page.url() === "about:blank", "주소로 띄운 장소 화면에서 바로 뒤로 가도 사이트를 나간다")
      check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
      await context.close()
    }
    {
      const { context, page, errors } = await open(browser, kind, { path: "/s/99999" })
      await settle(page, 2000)
      check((await heroName(page)) === "평창 육백마지기", `없는 명소의 주소는 목록을 연다(1위가 뜬다): ${await heroName(page)}`)
      // 없는 명소의 404는 화면이 처리한 것이라 오류로 보지 않는다
      const others = errors.filter((text) => !/status of 404/.test(text))
      check(others.length === 0, `콘솔 오류가 없다 ${others.join(" / ")}`)
      await context.close()
    }
    {
      // 버그: 겨울 통제로 그 밤의 평가가 빠진 명소의 주소는 말없이 오늘 밤의 그 명소를 열었다
      const { context, page, errors } = await open(browser, kind, { path: "/s/2/2026-11-30" })
      await waitHero(page, "태안 운여해변")
      check((await heroName(page)) === "태안 운여해변", `길이 막힌 밤의 주소는 그 밤의 목록을 연다(그 밤의 1위가 뜬다): ${await heroName(page)}`)
      const picker = kind === "mobile" ? ".bb main .nights" : LIST
      check((await pressedNight(page, picker)) === "월요일 밤", `목록은 공유한 밤에 머문다: ${await pressedNight(page, picker)}`)
      const closure = page.getByRole("dialog", { name: "평창 육백마지기" })
      await closure.waitFor({ timeout: 5_000 }).catch(() => {})
      check(await closure.isVisible().catch(() => false), "길이 막힌 밤이라 장소 화면 대신 그 명소의 경고창을 띄운다")
      check((await closure.innerText().catch(() => "")).includes("4월 1일까지"), "경고창에 통제가 끝나는 날을 적는다")
      check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
      await context.close()
    }
    {
      const { context, page, errors } = await open(browser, kind, {
        path: "/at/36.4336,126.356/2026-11-29",
        setup: (context) => captureShare(context, true),
      })
      await waitHero(page, "태안군 고남면 근처")
      check((await heroName(page)) === "태안군 고남면 근처", `좌표 주소는 그 자리를 지역 이름으로 띄운다: ${await heroName(page)}`)
      check((await pressedNight(page, PLACE)) === "내일 밤", `좌표 주소도 그 밤을 연다: ${await pressedNight(page, PLACE)}`)
      check(await page.getByRole("button", { name: /북마크/ }).first().isVisible(), "명소가 아닌 자리라 북마크할 수 있다")
      await page.getByRole("button", { name: "공유", exact: true }).first().click()
      await settle(page, 600)
      const shared = await page.evaluate(() => window.__shared)
      check(shared === `${BASE}/at/36.4336,126.356/2026-11-29?ref=share`, `좌표 자리의 공유 주소는 좌표 주소다: ${shared}`)
      check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
      await context.close()
    }
  },

  /** 넓은 화면: 장소 화면, 후보 목록, 지도가 같은 밤을 말한다 */
  async nights(browser, kind) {
    if (kind !== "desktop") return
    const { context, page, errors } = await open(browser, kind)
    await page.waitForSelector(".bb .pin", { timeout: 60_000 })
    await cloudLayer(page)
    check((await mapNight(page)) === (await pressedNight(page, LIST)), `처음에는 지도가 목록의 밤을 그린다: ${await mapNight(page)}`)

    await page.locator(`${PLACE} button`).nth(3).click()
    await settle(page, 2500)
    const fourth = await nightAt(page, PLACE, 3)
    check((await mapNight(page)) === fourth, `장소 화면에서 고른 "${fourth}"를 지도가 따라간다: ${await mapNight(page)}`)

    await page.locator(`${LIST} button`).nth(1).click()
    await settle(page, 2500)
    const second = await nightAt(page, LIST, 1)
    check((await pressedNight(page, PLACE)) === second, `목록에서 "${second}"를 고르면 장소 화면도 그 밤이다`)
    check((await mapNight(page)) === second, `목록에서 "${second}"를 고르면 지도도 그 밤이다: ${await mapNight(page)}`)

    // 버그: 장소 화면에서 고른 밤이, 목록의 밤을 바꿨다 되돌리면 지도에만 되살아났다
    await page.locator(`${PLACE} button`).nth(4).click()
    await settle(page, 2000)
    await page.locator(`${LIST} button`).nth(0).click()
    await settle(page, 2500)
    await page.locator(`${LIST} button`).nth(1).click()
    await settle(page, 2500)
    check(
      (await mapNight(page)) === second && (await pressedNight(page, PLACE)) === second,
      `목록의 밤을 바꿨다 되돌려도 지도와 장소 화면이 "${second}"로 같다: 지도 ${await mapNight(page)}, 장소 ${await pressedNight(page, PLACE)}`,
    )

    // 장소 화면에서 고른 밤이 있을 때 목록의 같은 밤을 다시 누르면 그 밤으로 맞춘다
    await page.locator(`${PLACE} button`).nth(3).click()
    await settle(page, 2000)
    await page.locator(`${LIST} button`).nth(1).click()
    await settle(page, 2500)
    check((await mapNight(page)) === second, `목록의 같은 밤을 다시 누르면 지도가 "${second}"로 돌아온다: ${await mapNight(page)}`)

    // 다른 장소를 고르면 장소 화면에서 고른 밤을 버린다
    await page.locator(`${PLACE} button`).nth(3).click()
    await settle(page, 2000)
    await page.locator(".bb .side .row").nth(2).click()
    await settle(page, 2500)
    check(
      (await mapNight(page)) === second && (await pressedNight(page, PLACE)) === second,
      `다른 장소를 고르면 목록의 밤 "${second}"로 돌아간다: 지도 ${await mapNight(page)}, 장소 ${await pressedNight(page, PLACE)}`,
    )
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 버그: 요일을 누를 때마다 그 밤을 서버에서 새로 받느라 1초 가까이 이전 요일의 목록이 떠 있었다. 이제 다른 밤들을 뒤에서
   * 명소 소개 없이(detail=false) 미리 받아 두고, 고르면 다시 받지 않고 바로 바꾼다. 한 번 본 밤으로 돌아갈 때도 받지 않는다.
   */
  async nightSwitch(browser, kind) {
    // 미리 받기는 첫 화면이 뜨기 전에 시작할 수 있어서 창을 열기 전부터 요청을 센다
    const requests = []
    const setup = (context) =>
      context.on("request", (request) => {
        const url = new URL(request.url())
        if (url.pathname.startsWith("/api/v1/recommendations/nights/")) requests.push(`${url.pathname}${url.search}`)
      })
    const { context, page, errors } = await open(browser, kind, { setup })
    const tomorrow = addDays(tapeTonight(), 1)
    const prefetched = () => requests.some((item) => item.includes(`/nights/${tomorrow}?`) && item.includes("detail=false"))
    for (let waited = 0; !prefetched() && waited < 15_000; waited += 200) await settle(page, 200)
    check(prefetched(), `처음 화면을 받은 뒤 내일 밤(${tomorrow})을 소개 없이 미리 받는다`)
    await settle(page, 500)

    const full = () => requests.filter((item) => !item.includes("detail=false"))
    const before = full().length
    const heading = page.locator(".bb .sec-title h2", { hasText: "후보" }).first()
    const second = await nightAt(page, LIST, 1)
    await page.locator(`${LIST} button`).nth(1).click()
    await settle(page, 300)
    check((await pressedNight(page, LIST)) === second, `"${second}"를 고르면 그 밤이 눌린다`)
    check((await heading.innerText()).startsWith(second), `목록이 바로 "${second}"로 바뀐다: ${await heading.innerText()}`)
    check(full().length === before, `미리 받은 밤은 다시 받지 않는다 (${full().slice(before).join(", ")})`)

    const first = await nightAt(page, LIST, 0)
    await page.locator(`${LIST} button`).nth(0).click()
    await settle(page, 300)
    await page.locator(`${LIST} button`).nth(1).click()
    await settle(page, 300)
    check((await heading.innerText()).startsWith(second), `"${first}"에 갔다 돌아와도 "${second}" 목록이다`)
    check(full().length === before, `한 번 본 밤으로 돌아갈 때는 받지 않는다 (${full().slice(before).join(", ")})`)
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 좁은 화면: 지도 탭이 장소 화면에서 고른 밤을 따르고, 지도 탭에서 고른 밤이 목록에도 반영된다 */
  async mapTab(browser, kind) {
    if (kind !== "mobile") return
    const { context, page, errors } = await open(browser, kind)
    await page.locator(`${PLACE} button`).nth(3).click()
    await settle(page, 2000)
    const fourth = await nightAt(page, PLACE, 3)
    await page.getByRole("tab", { name: "지도" }).click()
    await page.waitForSelector(".bb .pin", { timeout: 60_000 })
    await cloudLayer(page)
    check((await pressedNight(page, ".bb main .nights")) === fourth, `지도 탭의 날짜 칸이 장소 화면에서 고른 "${fourth}"이다`)
    check((await mapNight(page)) === fourth, `지도 탭의 구름이 "${fourth}"이다: ${await mapNight(page)}`)

    await page.locator(".bb main .nights button").nth(2).click()
    await settle(page, 2500)
    const third = await nightAt(page, ".bb main .nights", 2)
    check((await mapNight(page)) === third, `지도 탭에서 "${third}"를 고르면 구름도 그 밤이다: ${await mapNight(page)}`)
    await page.getByRole("tab", { name: "추천" }).click()
    await settle(page, 2000)
    check((await pressedNight(page, LIST)) === third, `추천 탭의 후보도 "${third}"이다`)
    check((await pressedNight(page, PLACE)) === third, `장소 화면도 "${third}"이다`)
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 좁은 화면의 첫 화면에서 다른 후보로 가는 길. 후보 목록은 장소 화면 아래 두 화면쯤에 있어서, 장소 화면 맨 위에
   * 그 밤 후보를 한 줄로 둔다. 첫 화면에 보이는지, 누르면 목록의 줄을 누른 것과 같은지, 장소 화면에서 다른 밤을
   * 고르면 그 밤의 후보로 가는 버튼으로 바뀌고 누르면 목록과 장소 화면과 지도가 같은 밤인지, "모두 보기"가 목록을
   * 다 펼치는지 본다. 넓은 화면에는 목록이 옆 칸에 있어 이 줄을 두지 않는다
   */
  async candStrip(browser, kind) {
    const { context, page, errors } = await open(browser, kind)
    const strip = page.locator(".bb .place-view .cand-strip")
    if (kind === "desktop") {
      check((await strip.count()) === 0, "넓은 화면의 장소 화면에는 후보 줄이 없다")
      await context.close()
      return
    }
    const chips = strip.locator("button.cand:not(.cand-all):not(.cand-follow)")
    const box = await strip.boundingBox()
    const navTop = (await page.locator(".bb .nav").boundingBox()).y
    check(box !== null && box.y + box.height <= navTop, "후보 줄이 첫 화면에 보인다")
    const time = await page.locator(".bb .place-view .bigtime").first().boundingBox()
    check(time !== null && time.y + time.height / 2 <= navTop, "후보 줄을 둬도 볼 시간이 첫 화면에 남는다")
    const rows = await page.locator(".bb .side .row.ranked").count()
    check((await chips.count()) >= 2, `후보 줄에 그 밤 후보가 여럿 있다: ${await chips.count()}`)
    check((await chips.first().getAttribute("aria-current")) === "true", "후보 줄의 첫 칸(1위)이 지금 떠 있는 곳이다")

    const second = (await chips.nth(1).locator(".cand-name").innerText()).trim()
    await chips.nth(1).click()
    await settle(page, 2000)
    check((await heroName(page)) === second, `후보 줄의 2번을 누르면 장소 화면이 "${second}"이다: ${await heroName(page)}`)
    check((await chips.nth(1).getAttribute("aria-current")) === "true", "누른 칸이 지금 떠 있는 곳으로 바뀐다")
    const listCurrent = await page.locator('.bb .side .row.ranked[aria-current="true"] .row-name').first().innerText()
    check(listCurrent.startsWith(second), `아래 목록에서도 같은 줄이 골라져 있다: ${listCurrent}`)

    await page.locator(`${PLACE} button`).nth(2).click()
    await settle(page, 2000)
    const third = await nightAt(page, PLACE, 2)
    const follow = strip.getByRole("button", { name: `${third} 후보 보기` })
    check((await follow.count()) === 1 && (await chips.count()) === 0, `장소 화면에서 "${third}"을 고르면 후보 줄이 그 밤의 후보로 가는 버튼이 된다`)
    await follow.click()
    await settle(page, 2500)
    check((await pressedNight(page, LIST)) === third, `버튼을 누르면 후보 목록이 "${third}"이다`)
    check((await pressedNight(page, PLACE)) === third, `장소 화면도 "${third}"이다`)
    check((await chips.count()) >= 1 && (await chips.first().getAttribute("aria-current")) === "true", "그 밤의 후보 줄이 다시 나오고 1위가 떠 있다")
    await page.getByRole("tab", { name: "지도" }).click()
    await page.waitForSelector(".bb .pin", { timeout: 60_000 })
    await cloudLayer(page)
    check((await mapNight(page)) === third, `지도 탭의 구름도 "${third}"이다: ${await mapNight(page)}`)
    await page.getByRole("tab", { name: "추천" }).click()
    await settle(page, 1500)

    const all = strip.locator("button.cand-all")
    const total = Number((await all.innerText()).match(/\d+/)?.[0])
    await all.click()
    await settle(page, 1500)
    const shownRows = await page.locator(".bb .side .row.ranked").count()
    check(shownRows === total && shownRows >= rows, `"${total}곳 모두 보기"를 누르면 목록이 다 펼쳐진다: ${shownRows}줄`)
    const title = await page.locator(".bb .side .sec").filter({ has: page.locator(".row.ranked") }).boundingBox()
    check(title !== null && title.y >= -2 && title.y < navTop, `목록 제목까지 내려간다: ${title?.y}`)
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 지도를 화면 가득 펼친다. 펼친 채로 표식을 누르면 지도 위에 미리보기가 뜨고, 자세히를 누르면 지도를 접고 장소 화면을
   * 연다. 뒤로 가기와 Esc는 사이트를 떠나지 않고 지도만 접는다. 광해 타일은 세계를 덮어서, 축소하면 새로 받는다.
   */
  async mapFull(browser, kind) {
    const tiles = []
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await fakePickApis(context)
        context.on("response", (response) => {
          if (response.url().includes(".pmtiles")) tiles.push(response.status())
        })
      },
    })
    if (kind === "mobile") await page.getByRole("tab", { name: "지도" }).click()
    const stack = page.locator(".bb .mapstack:visible").first()
    const fullButton = page.getByRole("button", { name: "전체 화면", exact: true })
    await page.locator(".bb .pin:visible").first().waitFor({ timeout: 30_000 })
    const covers = async () => {
      const box = await stack.boundingBox()
      const { width, height } = VIEWPORTS[kind].viewport
      return box !== null && box.x === 0 && box.y === 0 && box.width === width && box.height === height
    }
    check(!(await covers()), "처음에는 지도가 화면의 일부다")
    await fullButton.click()
    await settle(page, 800)
    check(await covers(), "전체 화면을 누르면 지도가 화면을 덮는다")
    const top = await page.evaluate(() => {
      const at = document.elementFromPoint(window.innerWidth / 2, window.innerHeight - 4)
      return at?.closest(".mapstack") !== null
    })
    check(top, "아래쪽 탭이나 다른 칸이 지도 위로 올라오지 않는다")
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/map-full-${kind}.png` })

    await page.goBack()
    await settle(page, 600)
    check(page.url().startsWith(BASE) && !(await covers()), "뒤로 가면 사이트를 떠나지 않고 지도만 접힌다")
    await fullButton.click()
    await settle(page, 600)
    await page.keyboard.press("Escape")
    await settle(page, 600)
    check(!(await covers()), "Esc로도 접힌다")

    await fullButton.click()
    await settle(page, 600)
    const before = tiles.length
    for (let step = 0; step < 3; step++) {
      await page.getByRole("button", { name: "축소" }).click()
      await settle(page, 900)
    }
    check(tiles.length > before && tiles.every((status) => status === 206 || status === 200), `축소하면 한국 밖의 광해 타일을 받는다 (${tiles.length - before}번)`)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/map-full-world-${kind}.png` })
    await page.getByRole("button", { name: "위치 맞추기" }).click()
    await settle(page, 1500)
    await page.locator(".bb .pin:visible").first().click({ force: true })
    const peek = page.locator(".bb .peek:visible").first()
    await peek.waitFor({ timeout: 5_000 }).catch(() => {})
    const name = ((await peek.locator(".nm").innerText({ timeout: 2_000 }).catch(() => "")).split("\n")[0] ?? "").trim()
    check(name !== "" && (await covers()), `펼친 채로 표식을 누르면 지도 위에 미리보기가 뜬다 (${name})`)

    // 고른 장소가 있으면 위치 맞추기가 그 장소를 가운데로 데려온다. 한 번 더 누르면 처음 범위다
    const offCentre = () =>
      page.evaluate(() => {
        const pin = document.querySelector(".bb .mapstack[data-full] .pin.sel")?.getBoundingClientRect()
        const map = document.querySelector(".bb .mapstack[data-full] .mapcanvas")?.getBoundingClientRect()
        if (!pin || !map) return null
        return Math.round(Math.hypot(pin.x + pin.width / 2 - (map.x + map.width / 2), pin.y + pin.height / 2 - (map.y + map.height / 2)))
      })
    // 표식 사이의 화면 거리로 지도가 얼마나 넓게 보이는지 잰다
    const spread = () =>
      page.evaluate(() => {
        const xs = [...document.querySelectorAll(".bb .mapstack[data-full] .pin")].map((pin) => pin.getBoundingClientRect().x)
        return Math.round(Math.max(...xs) - Math.min(...xs))
      })
    for (let step = 0; step < 2; step++) {
      await page.getByRole("button", { name: "축소" }).click()
      await settle(page, 700)
    }
    await page.getByRole("button", { name: "위치 맞추기" }).click()
    await settle(page, 2000)
    const near = await offCentre()
    const zoomedIn = await spread()
    check(near !== null && near < 60, `위치 맞추기를 누르면 고른 장소가 지도 가운데로 온다 (가운데에서 ${near}px)`)
    await page.getByRole("button", { name: "위치 맞추기" }).click()
    await settle(page, 2000)
    check((await spread()) < zoomedIn / 4, `이미 그곳을 보고 있을 때 누르면 처음 범위로 돌아간다 (표식 사이 ${zoomedIn} → ${await spread()}px)`)
    await peek.getByRole("button", { name: "자세히" }).click()
    await settle(page, 1200)
    check(!(await page.locator(".bb .mapstack[data-full]").count()), "자세히를 누르면 지도가 접힌다")
    check((await placeViewText(page)).includes(name), `그 장소의 화면이 열린다 (${name})`)
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 한국 밖의 자리를 고르면 하늘 밝기만 보여 주고, 한국에서만 되는 버튼은 내놓지 않는다. 하늘은 등급의 말로 설명하고,
   * 나라 안 순위는 상위 절반일 때만 흐리게 덧붙인다(일본 상위 12%). 그보다 아래인 곳(88)은 순위를 말하지 않는다
   */
  async pickAbroad(browser, kind) {
    const cases = [
      { skyBrightness: 0.82, skyClass: "DARK", skyRank: 12, name: "은하수가 잘 보이는 하늘", rank: "일본 상위 12%", shot: "pick-abroad" },
      { skyBrightness: 14, skyClass: "SUBURBAN", skyRank: 88, name: "은하수가 안 보이는 하늘", rank: null, shot: "pick-abroad-bright" },
    ]
    for (const sky of cases) {
      const { context, page, errors } = await open(browser, kind, {
        setup: async (context) => {
          await fakePickApis(context)
          const cors = { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" }
          await context.route(/\/api\/v1\/recommendations\/sky\?/, (route) => {
            const url = new URL(route.request().url())
            const data = { latitude: Number(url.searchParams.get("lat")), longitude: Number(url.searchParams.get("lon")), skyBrightness: sky.skyBrightness, skyClass: sky.skyClass, skyRank: sky.skyRank, skyRankCountry: "일본", litSurroundings: false, supported: false }
            return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ success: true, status: 200, message: "scenarios", data }) })
          })
        },
      })
      await pickOnMap(page, context, kind)
      const card = page.locator(".bb .pickcard:visible").first()
      await card.getByText("한국 밖은 하늘 밝기만 볼 수 있어요").waitFor({ timeout: 5_000 }).catch(() => {})
      const text = await card.innerText()
      check(text.includes("한국 밖은 하늘 밝기만 볼 수 있어요"), "한국 밖이면 하늘 밝기만 볼 수 있다고 적는다")
      const head = await card.locator(".pick-sky-head").innerText().catch(() => "")
      check(head.trim() === sky.name, `하늘은 등급의 말로 설명하고 순위로 앞세우지 않는다 (${head.replace(/\n/g, " ")})`)
      check(!text.includes("어두운 하늘이에요") && !text.includes("더 어두워요"), "나라 안 순위로 하늘을 말하지 않는다")
      const rank = await card.locator(".pick-sky .country-rank").innerText().catch(() => null)
      if (sky.rank) check(rank === sky.rank, `상위 절반이면 나라 안 순위를 짧게 덧붙인다 (${rank})`)
      else check(rank === null && !text.includes("일본"), `순위가 아래쪽이면 순위를 말하지 않는다 (${rank})`)
      const shown = await Promise.all(["앞으로 7일 보기", "여기서 출발", "더 어두운 곳 찾기"].map((name) => card.getByRole("button", { name }).isVisible().catch(() => false)))
      check(shown.every((visible) => !visible), `앞으로 7일 보기와 출발, 더 어두운 곳 찾기 버튼은 내놓지 않는다 (${shown})`)
      check(!(await card.getByRole("link", { name: /로드뷰/ }).isVisible().catch(() => false)), "로드뷰와 길찾기 링크도 내놓지 않는다")
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${sky.shot}-${kind}.png` })
      check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
      await context.close()
    }
  },

  /**
   * 지도에서 직접 고른 한국 땅의 지점에는 먼 시내 불빛이 보이는 정도를 흐린 한 줄로 덧붙인다. 바로 보이면, 위치에 따라
   * 보이면 각각 말하고, 안 보이거나 값이 없거나 모르는 값이면 아무것도 적지 않는다. 숫자는 보여 주지 않는다
   */
  async pickLights(browser, kind) {
    const cases = [
      { lights: { median: 3.2, max: 9.1, view: "DIRECT" }, line: "먼 시내 불빛이 바로 보여요", shot: "lights-direct" },
      { lights: { median: 0.74, max: 4.69, view: "PARTIAL" }, line: "위치에 따라 시내 불빛이 보일 수 있어요", shot: "lights-partial" },
      { lights: { median: 0, max: 0.1, view: "NONE" }, line: null, shot: "lights-none" },
      { lights: null, line: null, shot: "lights-absent" },
      { lights: { view: "FAR" }, line: null, shot: "lights-unknown" },
    ]
    for (const item of cases) {
      const { context, page, errors } = await open(browser, kind, { setup: (context) => fakePickApis(context, item.lights) })
      await pickOnMap(page, context, kind)
      const card = page.locator(".bb .pickcard:visible").first()
      await card.locator(".pick-sky-head").waitFor({ timeout: 5_000 }).catch(() => {})
      const line = await card.locator(".pick-sky .lights-in-view").innerText().catch(() => null)
      const text = await card.innerText()
      check(line === item.line, `${item.shot}: 먼 시내 불빛 줄이 ${item.line ?? "없다"} (${line})`)
      check(!/\b(3\.2|9\.1|0\.74|4\.69)\b/.test(text), "불빛 숫자는 보여 주지 않는다")
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${item.shot}-${kind}.png` })
      check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
      await context.close()
    }
  },

  /**
   * 좁은 화면에서 고른 자리의 카드가 길어도(불빛 줄, 버튼 다섯, 링크 둘) 지도 위 검색창 밑으로 들어가지 않는다. 카드 첫 줄의
   * 이름과 주소가 보이고, 카드 안을 굴려 마지막 링크까지 누를 수 있어야 한다. 짧은 화면(390x667)에서도 같다
   */
  async pickCardFits(browser, kind) {
    if (kind !== "mobile") return
    for (const height of [844, 667]) {
      const { context, page, errors } = await open(browser, kind, { setup: (context) => fakePickApis(context, { median: 3.2, max: 9.1, view: "DIRECT" }) })
      await page.setViewportSize({ width: 390, height })
      await pickOnMap(page, context, kind)
      const card = page.locator(".bb .pickcard:visible").first()
      await card.locator(".pick-sky .lights-in-view").waitFor({ timeout: 5_000 }).catch(() => {})
      await settle(page, 600)
      // 카드를 띄운 그대로의 화면에서 첫 줄 두 개(이름, 주소와 좌표)의 가운데를 무엇이 덮고 있는지 본다
      const head = await page.evaluate(() => {
        const card = document.querySelector(".bb .pickcard")
        return [".nm", ".sb"].map((selector) => {
          const line = card.querySelector(`:scope > ${selector}`)
          const rect = line.getBoundingClientRect()
          const at = document.elementFromPoint(rect.left + Math.min(24, rect.width / 2), rect.top + rect.height / 2)
          return { selector, ok: Boolean(at && line.contains(at)), at: at ? `${at.tagName.toLowerCase()}.${[...at.classList].join(".")}` : null }
        })
      })
      for (const line of head) check(line.ok, `${height}: 카드 첫 줄(${line.selector})이 검색창이나 지도 밖에 가리지 않는다 (그 자리: ${line.at})`)
      // 버튼과 링크를 하나씩, 사람이 하듯 카드 안과 화면을 굴려 보이게 한 뒤 그 가운데를 누를 수 있는지 본다
      const actions = await card.locator("button:not(.x-btn):visible, a:visible").count()
      const missed = []
      for (let index = 0; index < actions; index++) {
        const hit = await page.evaluate((index) => {
          const card = document.querySelector(".bb .pickcard")
          const shown = [...card.querySelectorAll("button:not(.x-btn), a")].filter((el) => el.getClientRects().length > 0)
          const el = shown[index]
          el.scrollIntoView({ block: "nearest" })
          // 지도 칸은 overflow: hidden이라 사람이 굴릴 수 없다. scrollIntoView가 굴려 놓은 것은 되돌린다
          for (let parent = card.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
            if (getComputedStyle(parent).overflowY === "hidden") parent.scrollTop = 0
          }
          // 아래 탭에 가리면 화면을 조금 더 굴린다
          const tabs = document.querySelector(".bb nav.nav.only-m")
          const floor = tabs ? Math.min(window.innerHeight, tabs.getBoundingClientRect().top) : window.innerHeight
          let rect = el.getBoundingClientRect()
          if (rect.bottom > floor) window.scrollBy(0, rect.bottom - floor + 8)
          rect = el.getBoundingClientRect()
          const at = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
          return { name: el.textContent.trim(), ok: Boolean(at && el.contains(at)) }
        }, index)
        if (!hit.ok) missed.push(hit.name)
      }
      check(actions >= 6 && missed.length === 0, `${height}: 카드의 버튼과 링크 ${actions}개를 모두 누를 수 있다 (못 누르는 것: ${missed.join(", ") || "없음"})`)
      if (process.env.SHOTS) {
        await page.evaluate(() => {
          const card = document.querySelector(".bb .pickcard")
          card.scrollTop = 0
          card.scrollIntoView({ block: "nearest" })
        })
        await page.screenshot({ path: `${process.env.SHOTS}/pick-card-${height}.png` })
      }
      check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
      await context.close()
    }
  },

  /** 좁은 화면: 지도를 한 번 누르면 아무것도 고르지 않고, 꾹 누르면 그 자리를 고른다 */
  async longPress(browser, kind) {
    if (kind !== "mobile") return
    const { context, page, errors } = await open(browser, kind, { setup: fakePickApis })
    await page.getByRole("tab", { name: "지도" }).click()
    await page.waitForSelector(".bb .pin", { timeout: 60_000 })
    await settle(page, 2500)
    const cdp = await context.newCDPSession(page)
    const box = await page.locator(".bb .maplibregl-canvas").boundingBox()
    // 표식이 드문 바다 쪽을 누른다
    const point = { x: box.x + box.width * 0.85, y: box.y + box.height * 0.9 }
    const touch = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points })
    await touch("touchStart", [point])
    await page.waitForTimeout(80)
    await touch("touchEnd", [])
    await settle(page)
    check((await page.locator(".bb .pickcard").count()) === 0, "한 번 짧게 누르면 위치를 고르지 않는다")
    await touch("touchStart", [point])
    await page.waitForTimeout(700)
    await touch("touchEnd", [])
    await settle(page, 1500)
    check((await page.locator(".bb .pickcard").count()) === 1, "꾹 누르면 그 자리의 카드가 뜬다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 지도에서 고른 것을 다시 누르면 고르기를 푼다. 명소 표식은 PC에서는 그 밤의 1위로, 좁은 화면에서는 미리보기를 닫고,
   * 빈 곳을 눌러 고른 자리는 그 자리를 다시 누르면 카드가 닫힌다. 멀리서 볼 때 이름표가 다른 표식이나 이름표를
   * 덮지 않는지도 본다
   */
  async mapReselect(browser, kind) {
    const { context, page, errors } = await open(browser, kind, { setup: fakePickApis })
    if (kind === "mobile") await page.getByRole("tab", { name: "지도" }).click()
    await page.waitForSelector(".bb .pin", { timeout: 60_000 })
    await settle(page, 2500)
    await page.mouse.move(0, 0)

    const labelClashes = () =>
      page.evaluate(() => {
        const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
        const pins = [...document.querySelectorAll(".bb .pin")]
        const shown = pins.filter((pin) => getComputedStyle(pin.querySelector(".pl")).display !== "none")
        const clashes = []
        for (const pin of shown) {
          if (pin.classList.contains("sel")) continue
          const label = pin.querySelector(".pl").getBoundingClientRect()
          for (const other of pins) {
            if (other === pin) continue
            const hitsMark = overlap(label, other.querySelector(".mk").getBoundingClientRect())
            const hitsLabel = shown.includes(other) && overlap(label, other.querySelector(".pl").getBoundingClientRect())
            if (hitsMark || hitsLabel) clashes.push(`${pin.getAttribute("aria-label")} → ${other.getAttribute("aria-label")}`)
          }
        }
        return { shown: shown.length, clashes }
      })
    const far = await labelClashes()
    check(far.clashes.length === 0, `멀리서 볼 때 이름표가 다른 표식이나 이름표를 덮지 않는다 (${far.clashes.slice(0, 3).join(", ")})`)

    // 명소 표식을 두 번 누른다. 1위가 아닌 등급 있는 곳을 고른다
    const target = page.locator('.bb .pin:not(.top):not(.closed)[data-level="GOOD"], .bb .pin:not(.top):not(.closed)[data-level="STRONG"]').first()
    const name = (await target.getAttribute("aria-label")) ?? ""
    await target.dispatchEvent("click")
    await settle(page, 800)
    check(((await page.locator(".bb .pin.sel").getAttribute("aria-label").catch(() => null)) ?? "") === name, `표식을 누르면 그곳을 고른다 (${name})`)
    if (kind === "mobile") check((await page.locator(".bb .peek").count()) === 1, "좁은 화면은 미리보기가 뜬다")
    await target.dispatchEvent("click")
    await settle(page, 800)
    if (kind === "mobile") {
      check((await page.locator(".bb .peek").count()) === 0, "같은 표식을 다시 누르면 미리보기를 닫는다")
      check((await page.locator(".bb .pin.sel").count()) === 0, "고른 표식도 풀린다")
    } else {
      const selected = page.locator(".bb .pin.sel")
      check((await selected.count()) === 1 && (await selected.evaluate((node) => node.classList.contains("top"))), "같은 표식을 다시 누르면 그 밤의 1위로 돌아간다")
    }

    // 빈 곳을 골랐다가 같은 자리를 다시 누른다. 좁은 화면은 고른 자리의 카드가 지도를 거의 다 덮어서 넓은 화면에서만 본다.
    // 넓은 화면도 카드가 지도 왼쪽을 덮으므로 카드 오른쪽의 빈 띠를 고른다
    if (kind === "desktop") {
      const box = await page.locator(".bb .maplibregl-canvas").boundingBox()
      await page.mouse.click(box.x + box.width * 0.96, box.y + box.height * 0.5)
      await settle(page, 1500)
      check((await page.locator(".bb .pickcard").count()) === 1, "빈 곳을 누르면 그 자리를 고른다")
      const dot = await page.locator(".bb .pick").boundingBox()
      if (dot) await page.mouse.click(dot.x + dot.width / 2, dot.y + dot.height / 2)
      await settle(page, 800)
      check((await page.locator(".bb .pickcard").count()) === 0 && (await page.locator(".bb .pick").count()) === 0, "고른 자리를 다시 누르면 고르기를 푼다")
    }
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 구름 시간 막대의 날짜와 시각은 자정을 넘어서도 차례로 간다 */
  async cloudTimes(browser, kind) {
    const { context, page, errors } = await open(browser, kind)
    if (kind === "mobile") await page.getByRole("tab", { name: "지도" }).click()
    await page.waitForSelector(".bb .pin", { timeout: 60_000 })
    await cloudLayer(page)
    // 내일 밤은 늘 저녁부터 아침까지 다 있다
    const picker = kind === "mobile" ? ".bb main .nights" : LIST
    await page.locator(`${picker} button`).nth(1).click()
    await settle(page, 2500)
    const slider = page.locator(".bb .timebar input")
    const max = Number(await slider.getAttribute("max"))
    const order = []
    for (let i = 0; i <= max; i++) {
      await slider.fill(String(i))
      const [day, time] = (await page.locator(".bb .timebar .tl-label").innerText()).split("\n")
      const [month, date] = day.match(/(\d+)\/(\d+)/).slice(1).map(Number)
      const hourText = time.trim()
      // 자정은 그 전날에 붙이므로 그날의 24시로 본다
      const hour =
        hourText === "자정" ? 24 : Number(hourText.match(/(\d+)시/)[1]) + (/^(오후|저녁|밤)/.test(hourText) && !/^밤 12/.test(hourText) ? 12 : 0)
      order.push({ key: month * 100 + date, hour, text: `${day.trim()} ${hourText}` })
    }
    const backwards = order.findIndex((item, i) => i > 0 && (item.key < order[i - 1].key || (item.key === order[i - 1].key && item.hour <= order[i - 1].hour)))
    check(order.length > 6, `시간 막대에 칸이 여러 개 있다 (${order.length})`)
    check(backwards < 0, `날짜와 시각이 거꾸로 가지 않는다${backwards < 0 ? "" : `: ${order[backwards - 1].text} → ${order[backwards].text}`}`)
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 달빛 달력은 장소 화면의 제목 옆과 카드의 달 칸에서, 장소가 없는 밤에는 그 밤의 안내 아래에서 열린다 */
  async moon(browser, kind) {
    const { context, page, errors } = await open(browser, kind)
    await page.locator(".bb .sec-link").click()
    await page.waitForSelector(".bb .mc-grid")
    check((await page.locator(".bb .mc-grid .mc-strip").count()) >= 42, "제목 옆 버튼으로 6주 달력이 열리고 칸마다 띠가 있다")
    await page.keyboard.press("Escape")
    await settle(page, 400)
    // 이슬과 불빛 칸도 누르는 칸(li.tap.more)이라 달 칸만 고른다
    const tile = page.locator(".bb .quick li.tap:not(.more) button")
    if (await tile.count()) {
      await tile.first().click()
      await page.waitForSelector(".bb .mc-grid")
      check(true, "카드의 달 칸으로도 달력이 열린다")
      await page.keyboard.press("Escape")
    }
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 추천 시간 옆의 물음표로 도움말을 연다. 열자마자 하룻밤을 훑기 시작해 단계마다 줄이 켜지고, 단계 번호로 건너뛰면
   * 마지막 단계에서 추천 시간을 말하고 금색 구간이 찬다. 시트는 뒤로 가기로 닫히고 장소 카드는 그대로 남는다.
   */
  async whyWindow(browser, kind) {
    const { context, page, errors } = await open(browser, kind)
    const hero = await heroName(page)
    const bigtime = (await page.locator(".bb .tonight .bigtime").first().innerText()).replace(/\?/g, "").trim()
    await page.getByRole("button", { name: "왜 이 시간인지 보기" }).first().click()
    const sheet = page.locator(".bb .sheet")
    await sheet.waitFor({ timeout: 5_000 })
    const title = await sheet.locator(".sheet-head h2").innerText()
    check(title.startsWith("왜 ") && title.includes(bigtime), `시트 제목이 카드의 추천 시간을 묻는다 (${title} / ${bigtime})`)
    const steps = await sheet.locator(".ww-steps button").count()
    check(steps >= 3 && steps <= 4, `단계는 어둠, 구름, (달), 추천이다 (${steps}개)`)
    check((await sheet.locator(".ww-row[data-off]").count()) === steps - 1, "처음에는 첫 줄만 켜져 있다")
    const first = await sheet.locator(".ww-say").innerText()
    check(/어두워(져)?요/.test(first), `첫 단계는 언제 어두워지는지 말한다 (${first.split("\n")[0]})`)
    const width = await sheet.locator(".ww-sky canvas").evaluate((canvas) => canvas.width)
    check(width > 0, "하늘 그림을 그린다")

    await sheet.locator(".ww-steps button").nth(steps - 1).click()
    await settle(page, 2_600)
    const last = await sheet.locator(".ww-say").innerText()
    check(last.includes("추천 시간이에요"), `마지막 단계는 추천 시간을 말한다 (${last.split("\n")[0]})`)
    check((await sheet.locator(".ww-row[data-off]").count()) === 0, "마지막 단계에서는 모든 줄이 켜져 있다")
    const fill = await sheet.locator(".ww-fill").evaluate((node) => Number(getComputedStyle(node).getPropertyValue("--fill")))
    check(fill > 0, `추천 구간이 금색으로 차오른다 (${fill.toFixed(2)})`)
    const current = await sheet.locator('.ww-steps button[aria-current="step"]').innerText()
    check(current.trim() === String(steps), "누른 단계 번호가 지금 단계로 표시된다")

    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0, "뒤로 가기로 시트가 닫힌다")
    check((await heroName(page)) === hero, "시트를 닫아도 보던 장소 카드가 그대로다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 가볼 만한 곳이 없는 밤(장소 화면이 없다)에도 달빛 달력과 촬영 안내를 열 수 있다 */
  async emptyNight(browser, kind) {
    const setup = (context) =>
      context.route("**/api/v1/recommendations/tonight**", async (route) => {
        const body = await tape.json(route)
        body.data.places = []
        await route.fulfill({ json: body, headers: { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" } })
      })
    const { context, page, errors } = await open(browser, kind, { setup, ready: ".bb main .tonight" })
    check((await page.locator(".bb .place-view").count()) === 0, "장소 화면이 없는 밤이다")
    await page.getByRole("button", { name: "달빛 달력" }).first().click()
    await page.waitForSelector(".bb .mc-grid")
    const basis = await page.locator(".bb .mc-basis").innerText()
    check((await page.locator(".bb .mc-grid .mc-strip").count()) >= 42, `장소가 없어도 달빛 달력이 열린다 (${basis})`)
    await page.keyboard.press("Escape")
    await settle(page, 400)
    await page.getByRole("button", { name: "별 사진 찍는 법" }).first().click()
    await page.waitForSelector(".bb .guide")
    check(true, "장소가 없어도 촬영 안내가 열린다")
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0, "뒤로 가기로 닫힌다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 별 보기 어려운 밤에 들어오면 첫 화면에 다음 좋은 밤을 한 줄로 알린다(백엔드 이슈 #51). 누르면 후보 목록이 그 밤이 된다.
   * 옆의 알림 받기는 로그인하지 않았으면 로그인 창을 열고, 로그인하면 그 밤의 가장 좋은 곳을 북마크하고 알림을 켠다.
   * 오늘 밤의 후보를 모두 별 보기 어려운 곳으로 바꾸고, 밤마다의 등급도 오늘 밤만 NO로 바꿔서 만든다
   */
  async nextNight(browser, kind) {
    const tonight = tapeTonight()
    const cors = { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST, DELETE, OPTIONS" }
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL", loggedIn: false })
    const alerts = fakeAlerts({ origin: BASE, device: "ready" })
    const bookmarks = []
    const posted = []
    let goodDate = null
    const setup = async (context) => {
      await members.setup(context)
      await alerts.setup(context)
      await context.route("**/api/v1/recommendations/tonight**", async (route) => {
        const body = await tape.json(route)
        for (const place of body.data.places) place.level = "NO"
        await route.fulfill({ json: body, headers: cors })
      })
      await context.route(/\/api\/v1\/recommendations\/nights(\?|$)/, async (route) => {
        const body = await tape.json(route)
        for (const night of body.data.nights) {
          if (night.date === tonight) {
            night.level = "NO"
            night.goodCount = 0
          }
        }
        goodDate = body.data.nights.find((night) => night.date > tonight && (night.level === "GOOD" || night.level === "STRONG"))?.date ?? null
        await route.fulfill({ json: body, headers: cors })
      })
      await context.route("**/api/v1/bookmarks**", (route) => {
        const request = route.request()
        if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
        if (request.method() === "POST") {
          const body = request.postDataJSON()
          const saved = { bookmarkId: bookmarks.length + 1, ...body, latitude: body.latitude ?? 37.6, longitude: body.longitude ?? 128.7, address: body.address ?? "", memo: null }
          bookmarks.push(saved)
          return route.fulfill({ status: 200, headers: cors, json: { success: true, status: 200, message: "scenarios", data: saved } })
        }
        return route.fulfill({ status: 200, headers: cors, json: { success: true, status: 200, message: "scenarios", data: bookmarks } })
      })
      await context.route(/\/api\/v1\/events$/, (route) => {
        const request = route.request()
        if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
        posted.push(request.postDataJSON().name)
        return route.fulfill({ status: 200, headers: cors, json: { success: true, status: 200, message: "ok", data: null } })
      })
    }
    const { context, page, errors } = await open(browser, kind, { setup, ready: ".bb main .tonight" })
    const line = page.locator(".bb .next-night")
    await line.waitFor({ timeout: 30_000 }).catch(() => {})
    check(goodDate !== null, `녹화본의 이번 주에 좋은 밤이 있다: ${goodDate}`)
    const lineText = (await line.innerText().catch(() => "")).replace(/\n/g, " ")
    check(lineText.includes("다음 좋은 밤"), `별 보기 어려운 밤의 첫 화면에 다음 좋은 밤을 알린다: ${lineText}`)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/next-night-${kind}.png` })
    await page.locator(".bb .next-night-go").click()
    await settle(page, 2000)
    const [, month, day] = (goodDate ?? "0-0-0").split("-").map(Number)
    const pressed = await page.locator(`${LIST} button[aria-pressed="true"]`).first().getAttribute("aria-label").catch(() => "")
    check(Boolean(pressed?.includes(`${month}월 ${day}일`)), `누르면 후보 목록이 그 밤이 된다: ${pressed} / ${goodDate}`)
    check((await page.locator(".bb .next-night").count()) === 0, "좋은 밤에는 그 줄이 없다")
    check(posted.includes("NEXT_NIGHT") && posted.includes("NIGHT_CHANGE"), `다음 좋은 밤을 누른 것을 센다: ${JSON.stringify(posted)}`)

    // 오늘 밤으로 돌아와 알림을 받는다
    await page.locator(`${LIST} button`).first().click()
    await settle(page, 1500)
    await page.locator(".bb .next-night-alert").click()
    await page.getByLabel("이메일").waitFor({ timeout: 5_000 })
    check((await page.locator(".bb .sheet").innerText()).includes("좋은 밤을 알려"), "로그인 창이 알림 때문에 열렸다고 알린다")
    await page.getByLabel("이메일").fill("star@example.com")
    await page.getByLabel("비밀번호").fill("password1!")
    await page.locator(".bb .sheet form").getByRole("button", { name: "로그인" }).click()
    await page.waitForFunction(() => document.body.innerText.includes("좋은 밤에 알려 드릴게요"), null, { timeout: 15_000 }).catch(() => {})
    check(bookmarks.length === 1, `로그인하면 그 밤의 가장 좋은 곳을 북마크한다: ${JSON.stringify(bookmarks.map((item) => item.name))}`)
    check(alerts.server.settings.enabled === true && alerts.server.registers.length === 1, `이어서 알림을 켠다 (켜짐 ${alerts.server.settings.enabled}, 구독 ${alerts.server.registers.length})`)
    check(posted.includes("ALERT_ON") && posted.includes("SAVE") && posted.includes("LOGIN_OPEN"), `켠 것을 센다: ${JSON.stringify(posted)}`)
    await settle(page, 1500)
    check((await page.locator(".bb .next-night-alert").count()) === 0, "알림을 켰으면 알림 받기 버튼이 사라진다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 홈 화면에 추가하지 않은 아이폰 사파리에서 다음 좋은 밤 줄의 알림 받기를 누르면, 로그인 창 대신 홈 화면에 추가하는 법을
   * 그 줄 아래에 알린다. 홈 화면 앱은 사파리와 저장소가 따로라 사파리에서 로그인해도 그 앱에서는 다시 로그인해야 한다
   */
  async nextNightIphone(browser, kind) {
    const tonight = tapeTonight()
    const cors = { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" }
    const alerts = fakeAlerts({ origin: BASE, device: "iphone-tab" })
    const setup = async (context) => {
      await alerts.setup(context)
      await context.route("**/api/v1/recommendations/tonight**", async (route) => {
        const body = await tape.json(route)
        for (const place of body.data.places) place.level = "NO"
        await route.fulfill({ json: body, headers: cors })
      })
      await context.route(/\/api\/v1\/recommendations\/nights(\?|$)/, async (route) => {
        const body = await tape.json(route)
        for (const night of body.data.nights) if (night.date === tonight) night.level = "NO"
        await route.fulfill({ json: body, headers: cors })
      })
    }
    const { context, page, errors } = await open(browser, kind, { setup, ready: ".bb main .tonight" })
    await page.locator(".bb .next-night-alert").click({ timeout: 30_000 })
    await settle(page, 600)
    const notice = await page.locator(".bb .next-night-notice").innerText().catch(() => "")
    check(notice.includes("홈 화면에 추가"), `홈 화면에 추가하는 법을 알린다: ${notice}`)
    check((await sheetCount(page)) === 0, "로그인 창을 열지 않는다")
    check(alerts.server.keyRequests === 0, "구독하지 않는다")
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/next-night-iphone-${kind}.png` })
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 두 주 안의 유성우는 목록 위에 한 줄로 알리고, 누르면 그 밤을 연다. 예보가 닿는 밤이면 후보 목록이 그 밤으로 바뀌고,
   * 닿지 않으면 달빛 달력이 그 날짜를 고른 채 열린다. 녹화한 날에는 두 주 안의 현상이 없을 수 있어서 현상 응답을 만들어 준다.
   * 장소 카드에는 은하수 줄이 늘 있다(뜨지 않는 철에는 언제부터 다시 보이는지 적는다).
   */
  async skyEvents(browser, kind) {
    const tonight = tapeTonight()
    const cors = { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" }
    const upcoming = (night, withinForecast) => ({
      success: true,
      status: 200,
      data: {
        startDate: tonight,
        events: [
          {
            night,
            withinForecast,
            event: { id: "test-geminids", type: "METEOR_SHOWER", name: "쌍둥이자리 유성우", peak: `${addDays(night, 1)}T00:00:00+09:00`, zhr: 150 },
          },
        ],
      },
    })
    const near = addDays(tonight, 2)
    const nearSetup = async (context) => {
      await context.route("**/api/v1/recommendations/events**", (route) => route.fulfill({ json: upcoming(near, true), headers: cors }))
      // 밤 고르기의 그 밤 칸에도 현상을 붙인다
      await context.route(/\/api\/v1\/recommendations\/nights(\?|$)/, async (route) => {
        const body = await tape.json(route)
        for (const night of body?.data?.nights ?? []) {
          if (night.date === near) night.events = [upcoming(near, true).data.events[0].event]
        }
        await route.fulfill({ json: body, headers: cors })
      })
    }
    {
      const { context, page, errors } = await open(browser, kind, { setup: nearSetup })
      const notice = page.locator(".bb .event-notice")
      await notice.waitFor({ timeout: 30_000 })
      const text = await notice.innerText()
      check(text.includes("쌍둥이자리 유성우") && text.includes("이상적인 하늘에서 시간당 150개"), `목록 위에 다가오는 유성우를 알린다: ${text.replace(/\n/g, " ")}`)
      check((await page.locator(`${LIST} button`).nth(2).getAttribute("data-event")) !== null, "그 밤의 날짜 칸에 현상 표시가 있다")
      // 하늘 등급 칸("은하수가 보이는 하늘")과 헷갈리지 않게 은하수 줄의 문구로 찾는다. 뜨지 않는 철이면 다시 보이는 날을 기다린다
      const milkyWay = page.locator(".bb .place-view .quick li", { hasText: /^은하수( 철이 아니에요| 보여요)/ })
      await page
        .waitForFunction(() => /다시 떠요|보여요\n/.test(document.querySelector(".bb .place-view .quick")?.textContent ?? ""), null, { timeout: 10_000 })
        .catch(() => {})
      const milkyWayText = (await milkyWay.count()) > 0 ? (await milkyWay.first().innerText()).replace(/\n/g, " ") : ""
      check(/^은하수 보여요 |^은하수 철이 아니에요 .*다시 떠요$/.test(milkyWayText), `장소 카드에 은하수 줄이 있다: ${milkyWayText}`)
      const expected = await nightAt(page, LIST, 2)
      await notice.click()
      await settle(page, 2500)
      check((await pressedNight(page, LIST)) === expected, `안내를 누르면 후보 목록이 그 밤(${expected})으로 바뀐다: ${await pressedNight(page, LIST)}`)
      check((await sheetCount(page)) === 0, "예보가 닿는 밤이라 달력은 열지 않는다")
      check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
      await context.close()
    }

    const far = addDays(tonight, 10)
    const farSetup = (context) =>
      context.route("**/api/v1/recommendations/events**", (route) => route.fulfill({ json: upcoming(far, false), headers: cors }))
    {
      const { context, page, errors } = await open(browser, kind, { setup: farSetup })
      const notice = page.locator(".bb .event-notice")
      await notice.waitFor({ timeout: 30_000 })
      await notice.click()
      await page.waitForSelector(".bb .mc-grid")
      const [, m, d] = far.split("-").map(Number)
      const pressed = await page.locator(".bb .mc-grid button[aria-pressed=\"true\"]").getAttribute("aria-label")
      check(pressed?.startsWith(`${m}월 ${d}일`) === true, `예보가 닿지 않는 밤은 달빛 달력이 그 날짜를 고른 채 열린다: ${pressed}`)
      await page.goBack()
      await settle(page, 600)
      check((await sheetCount(page)) === 0, "뒤로 가기로 달력이 닫힌다")
      check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
      await context.close()
    }
  },

  /** 닉네임을 바꾸면 머리의 이름이 바로 달라지고, 새로 고쳐도 남는다. 규칙에 어긋나거나 남이 쓰는 닉네임은 보내지 않는다 */
  async nickname(browser, kind) {
    // 규칙이 생기기 전에 가입해 이모지가 든 닉네임을 쓰는 사람이다
    const { server, setup } = fakeMembers({ nickname: "홍길동😀", taken: ["은하수"] })
    const { context, page, errors } = await open(browser, kind, { setup })
    const account = page.locator(".bb .acct.on")
    await account.waitFor({ timeout: 30_000 })
    check((await account.innerText()).includes("홍길동😀님"), "제공자가 준 닉네임으로 로그인되어 있다")

    await account.click()
    check((await page.locator(".bb .acct-menu .acct-account").innerText()) === "카카오 계정 · star@example.com", "계정 메뉴에 가입한 계정과 이메일이 보인다")
    await page.getByRole("menuitem", { name: "닉네임 바꾸기" }).click()
    const input = page.locator(".bb .sheet #nickname")
    await input.waitFor()
    check((await input.inputValue()) === "홍길동😀", "지금 닉네임이 입력란에 들어 있다")
    const save = page.locator(".bb .sheet").getByRole("button", { name: "저장" })
    check(await save.isDisabled(), "바꾸지 않으면 저장을 누를 수 없다")

    await input.fill("별")
    check((await page.locator(".bb .sheet .field-error").count()) === 0, "적는 중에는 짧다고 말하지 않는다")
    await save.click()
    await settle(page, 300)
    check((await page.locator(".bb .sheet .field-error").innerText().catch(() => "")).includes("2자 이상"), "저장을 누르면 짧다는 까닭을 입력란 아래에 적는다")
    await input.fill("별지기⭐")
    check((await page.locator(".bb .sheet .field-error").innerText().catch(() => "")).includes("한글, 영문"), "쓸 수 없는 글자는 적는 대로 알린다")
    await save.click()
    await settle(page, 300)
    check(server.patches.length === 0, "규칙에 어긋난 닉네임은 서버로 보내지 않는다")
    check((await page.locator(".bb .sheet .field-note").innerText()).includes("예고 없이 바꿀 수 있어요"), "부적절한 닉네임은 예고 없이 바꿀 수 있다고 알린다")

    await input.fill("은하수")
    await waitFieldError(page, "이미 다른 분")
    check((await fieldError(page)).includes("이미 다른 분이 쓰는"), "다른 회원이 쓰는 닉네임은 적는 동안 미리 알린다")
    await save.click()
    await settle(page, 300)
    check(server.patches.length === 0, "남이 쓰는 닉네임은 보내지 않는다")

    await input.fill("  밤하늘 산책 ")
    check((await page.locator(".bb .sheet .field-error").count()) === 0, "고치면 까닭이 사라진다")
    await save.click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 10_000 })
    check(server.patches.join() === "밤하늘 산책", `앞뒤 공백을 떼고 한 번 보낸다 (${server.patches.join(" / ")})`)
    check((await account.innerText()).includes("밤하늘 산책님"), "저장하면 머리의 이름이 바로 바뀐다")

    await page.reload({ waitUntil: "domcontentloaded" })
    await page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
    await account.waitFor({ timeout: 30_000 })
    check((await account.innerText()).includes("밤하늘 산책님"), "새로 고쳐도 바꾼 닉네임이 남는다")

    await account.click()
    await page.getByRole("menuitem", { name: "닉네임 바꾸기" }).click()
    await page.waitForSelector(".bb .sheet #nickname")
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0 && page.url().startsWith(BASE), "닉네임 시트도 뒤로 가기로 닫힌다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 소셜로 방금 가입하면 기본 닉네임이 든 닉네임 시트가 한 번 뜬다. 그대로 시작할 수도, 바꿀 수도 있다 */
  async welcome(browser, kind) {
    const { server, setup } = fakeMembers({ nickname: "별지기4821" })
    const { context, page, errors } = await open(browser, kind, { setup })
    check((await sheetCount(page)) === 0, "이미 가입한 사람에게는 뜨지 않는다")
    // 재발급은 겹치면 거절되므로 첫 화면의 로그인 확인이 끝난 뒤에 돌아온다
    await page.waitForSelector(".bb .acct.on", { timeout: 10_000 })

    await page.goto(`${BASE}/oauth/callback?welcome=1`, { waitUntil: "domcontentloaded" })
    const input = page.locator(".bb .sheet #nickname")
    await input.waitFor({ timeout: 90_000 })
    check((await input.inputValue()) === "별지기4821", "기본 닉네임이 들어 있다")
    const start = page.locator(".bb .sheet").getByRole("button", { name: "이대로 시작" })
    check(await start.isEnabled(), "기본 닉네임 그대로 시작할 수 있다")
    await input.fill("밤하늘 산책")
    await page.locator(".bb .sheet").getByRole("button", { name: "저장" }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 10_000 })
    check(server.patches.join() === "밤하늘 산책", "고친 닉네임을 저장한다")
    check((await page.locator(".bb .acct.on").innerText()).includes("밤하늘 산책님"), "머리의 이름이 바로 바뀐다")

    await page.reload({ waitUntil: "domcontentloaded" })
    await page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
    await settle(page, 1500)
    check((await sheetCount(page)) === 0, "새로 고치면 다시 뜨지 않는다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 비밀번호를 잊은 이메일 회원은 로그인 시트에서 코드를 받아 새 비밀번호로 바꾸고 그대로 로그인한다 */
  async passwordReset(browser, kind) {
    const { server, setup } = fakeMembers({ nickname: "별지기", provider: "LOCAL", loggedIn: false })
    const { context, page, errors } = await open(browser, kind, { setup })
    await page.locator(".bb .acct").first().click()
    await page.getByRole("button", { name: "비밀번호를 잊었어요" }).click()
    const sheet = page.locator(".bb .sheet")
    await sheet.getByText("비밀번호 찾기").first().waitFor()
    await page.getByLabel("이메일").fill("star@example.com")
    const submit = sheet.locator("form").getByRole("button", { name: "비밀번호 바꾸기" })
    await submit.click()
    await settle(page, 300)
    check((await sheet.locator(".login-error").innerText()).includes("재설정 코드를 받아"), "코드를 받기 전에는 보내지 않는다")

    await page.getByRole("button", { name: "재설정 코드 받기" }).click()
    await page.getByLabel("인증 코드").waitFor({ timeout: 5_000 })
    check(server.resetCodes.join() === "star@example.com", "적은 이메일로 재설정 코드를 보낸다")
    check((await sheet.innerText()).includes("가입한 이메일이면 코드가 가요"), "가입 여부는 말하지 않고 메일함을 보라고 한다")

    await page.getByLabel("인증 코드").fill("000000")
    await page.getByLabel("새 비밀번호").fill("newpass1!")
    await submit.click()
    await page.waitForFunction(() => document.querySelector(".bb .sheet .login-error")?.textContent?.includes("재설정 코드가"), null, { timeout: 5_000 })
    check(server.password === "password1!", "코드가 틀리면 비밀번호는 그대로다")

    await page.getByLabel("인증 코드").fill("654321")
    await submit.click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 10_000 })
    check(server.password === "newpass1!", "새 비밀번호로 바꾼다")
    check((await page.locator(".bb .acct.on").count()) > 0, "바꾼 비밀번호로 바로 로그인된다")
    const unexpected = errors.filter((error) => !/status of 400/.test(error))
    check(unexpected.length === 0, `콘솔 오류가 없다 ${unexpected.join(" / ")}`)
    await context.close()
  },

  /** 이메일 회원은 계정 메뉴에서 비밀번호를 바꾸고, 소셜 회원에게는 그 메뉴가 없다 */
  async passwordChange(browser, kind) {
    const { server, setup } = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const { context, page, errors } = await open(browser, kind, { setup })
    const account = page.locator(".bb .acct.on")
    await account.waitFor({ timeout: 30_000 })
    await account.click()
    await page.getByRole("menuitem", { name: "비밀번호 바꾸기" }).click()
    const sheet = page.locator(".bb .sheet")
    await sheet.waitFor()
    await page.getByLabel("지금 비밀번호").fill("wrong")
    await page.getByLabel("새 비밀번호").fill("short")
    await sheet.getByRole("button", { name: "바꾸기" }).click()
    await waitFieldError(page, "8자 이상")
    check((await fieldError(page)).includes("8자 이상"), "새 비밀번호 규칙은 보내기 전에 알린다")
    await page.getByLabel("새 비밀번호").fill("newpass1!")
    await sheet.getByRole("button", { name: "바꾸기" }).click()
    await waitFieldError(page, "맞지 않아요")
    check((await fieldError(page)).includes("지금 비밀번호가 맞지 않아요"), "지금 비밀번호가 틀리면 알린다")

    await page.getByLabel("지금 비밀번호").fill("password1!")
    await sheet.getByRole("button", { name: "바꾸기" }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 10_000 })
    await page.getByText("비밀번호를 바꿨어요").first().waitFor({ timeout: 5_000 })
    check(server.password === "newpass1!", "새 비밀번호로 바꾼다")
    check((await account.count()) > 0, "이 기기는 로그인이 이어진다")
    const unexpected = errors.filter((error) => !/status of 400/.test(error))
    check(unexpected.length === 0, `콘솔 오류가 없다 ${unexpected.join(" / ")}`)
    await context.close()
  },

  /** 같은 이메일로 다섯 번 틀리면 15분 막는다고 알리고 비밀번호 찾기로 이끈다 */
  async loginLimit(browser, kind) {
    const { setup } = fakeMembers({ nickname: "별지기", provider: "LOCAL", loggedIn: false })
    const { context, page, errors } = await open(browser, kind, { setup })
    await page.locator(".bb .acct").first().click()
    await page.getByLabel("이메일").fill("star@example.com")
    const loginButton = page.locator(".bb .sheet form").getByRole("button", { name: "로그인" })
    const loginError = () => page.locator(".bb .sheet .login-error").innerText().catch(() => "")
    for (let i = 0; i < 5; i++) {
      await page.getByLabel("비밀번호").fill(`wrong${i}`)
      await loginButton.click()
      await page.waitForFunction(() => document.querySelector(".bb .sheet .login-error"), null, { timeout: 5_000 })
      await settle(page, 200)
    }
    check((await loginError()).includes("맞지 않아요"), "틀리면 이메일이나 비밀번호가 맞지 않다고 한다")
    await page.getByLabel("비밀번호").fill("password1!")
    await loginButton.click()
    await page.waitForFunction(() => document.querySelector(".bb .sheet .login-error")?.textContent?.includes("15분"), null, { timeout: 5_000 }).catch(() => {})
    check((await loginError()).includes("15분 동안 로그인할 수 없어요"), "다섯 번 틀린 뒤에는 맞는 비밀번호도 막혔다고 알린다")
    // 틀린 비밀번호와 429는 서버가 답한 것이고, 로그인 함수는 실패를 콘솔에 남긴다
    const unexpected = errors.filter((error) => !/status of (400|429)|\[login\] 에러/.test(error))
    check(unexpected.length === 0, `콘솔 오류가 없다 ${unexpected.join(" / ")}`)
    await context.close()
  },

  /** 이메일 회원은 계정 메뉴에서 비밀번호를 넣어 탈퇴하고, 틀리면 까닭을 적고 그대로 남는다 */
  async withdrawLocal(browser, kind) {
    const { server, setup } = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const { context, page, errors } = await open(browser, kind, { setup })
    const account = page.locator(".bb .acct.on")
    await account.waitFor({ timeout: 30_000 })
    await account.click()
    await page.getByRole("menuitem", { name: "탈퇴하기" }).click()
    const sheet = page.locator(".bb .sheet")
    await sheet.waitFor()
    check((await sheet.innerText()).includes("북마크"), "무엇이 지워지는지 먼저 보여 준다")
    const submit = sheet.getByRole("button", { name: "탈퇴" })

    await submit.click()
    await settle(page, 300)
    check(server.withdrawals.length === 0, "비밀번호를 넣지 않으면 보내지 않는다")
    await page.getByLabel("비밀번호").fill("wrong")
    await submit.click()
    await waitFieldError(page, "맞지 않아요")
    check((await fieldError(page)).includes("비밀번호가 맞지 않아요"), "틀린 비밀번호는 입력란 아래에 알린다")
    check((await account.count()) > 0, "틀리면 로그인한 채로 남는다")

    await page.getByLabel("비밀번호").fill("password1!")
    await submit.click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 10_000 })
    await page.getByText("탈퇴했어요").first().waitFor({ timeout: 5_000 })
    check((await page.locator(".bb .acct.on").count()) === 0, "탈퇴하면 바로 로그아웃 상태다")
    // 틀린 비밀번호에 서버가 답한 400은 브라우저가 콘솔에 남기는 것이라 뺀다
    const unexpected = errors.filter((error) => !/status of 400/.test(error))
    check(unexpected.length === 0, `콘솔 오류가 없다 ${unexpected.join(" / ")}`)
    await context.close()
  },

  /** 소셜 회원은 가입한 서비스에 한 번 더 로그인하러 가고, 돌아오면 로그아웃 상태로 탈퇴를 알린다 */
  async withdrawSocial(browser, kind) {
    const { server, setup } = fakeMembers({ nickname: "별지기4821", provider: "GOOGLE" })
    const { context, page, errors } = await open(browser, kind, { setup })
    const account = page.locator(".bb .acct.on")
    await account.waitFor({ timeout: 30_000 })
    await account.click()
    await page.getByRole("menuitem", { name: "탈퇴하기" }).click()
    const sheet = page.locator(".bb .sheet")
    await sheet.waitFor()
    check((await sheet.innerText()).includes("구글과 별볼일의 연결"), "가입한 서비스의 연결도 끊는다고 알린다")
    check((await page.getByLabel("비밀번호").count()) === 0, "소셜 회원에게는 비밀번호를 묻지 않는다")
    check((await page.getByRole("menuitem", { name: "비밀번호 바꾸기" }).count()) === 0, "소셜 회원의 계정 메뉴에는 비밀번호 바꾸기가 없다")

    await sheet.getByRole("button", { name: "구글로 확인하고 탈퇴" }).click()
    await page.waitForURL((url) => url.pathname === "/" && !url.search.includes("withdraw"), { timeout: 30_000 })
    await page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
    await page.getByText("탈퇴했어요").first().waitFor({ timeout: 10_000 })
    check(server.withdrawals.some((url) => url.includes("/oauth2/authorization/google?withdraw=")), "탈퇴 표를 붙여 구글 로그인으로 간다")
    check((await page.locator(".bb .acct.on").count()) === 0, "돌아오면 로그아웃 상태다")
    check(!page.url().includes("withdrawn"), "주소에 남은 표시는 지운다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 다른 계정으로 로그인했거나 취소해서 탈퇴하지 못하면 로그인한 채로 돌아와 알린다 */
  async withdrawFailed(browser, kind) {
    const { setup } = fakeMembers({ nickname: "별지기4821", provider: "KAKAO", withdrawal: "failed" })
    const { context, page, errors } = await open(browser, kind, { setup })
    const account = page.locator(".bb .acct.on")
    await account.waitFor({ timeout: 30_000 })
    await account.click()
    await page.getByRole("menuitem", { name: "탈퇴하기" }).click()
    await page.locator(".bb .sheet").getByRole("button", { name: "카카오로 확인하고 탈퇴" }).click()
    await page.waitForURL((url) => url.pathname === "/" && !url.search.includes("withdraw"), { timeout: 30_000 })
    await page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
    await page.getByText("탈퇴하지 못했어요").first().waitFor({ timeout: 10_000 })
    await account.waitFor({ timeout: 10_000 }).catch(() => {})
    check((await account.count()) > 0, "탈퇴하지 못했으면 로그인한 채로 남는다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 페이지가 열리자마자 띄우는 토스트(소셜 로그인 실패)도 보인다. 토스트 영역이 구독하기 전에 띄워 사라지던 버그를 다시 밟는다 */
  async loginErrorToast(browser, kind) {
    const { context, page, errors } = await open(browser, kind)
    await page.goto(`${BASE}/login?error=oauth`, { waitUntil: "domcontentloaded" })
    const shown = await page.getByText("소셜 로그인을 하지 못했어요").first().waitFor({ timeout: 30_000 }).then(() => true, () => false)
    check(shown, "소셜 로그인 실패를 알린다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 소셜 로그인에서 돌아오면 새로 고치지 않아도 로그인한 채로 첫 화면이 열린다. 재발급이 겹쳐 풀리던 버그를 다시 밟는다 */
  async socialReturn(browser, kind) {
    const { server, setup } = fakeMembers({ nickname: "별지기4821" })
    const { context, page, errors } = await open(browser, kind, { setup })
    // 첫 화면의 재발급이 끝난 뒤에 소셜 로그인에서 돌아온 것처럼 콜백을 연다
    await page.waitForSelector(".bb .acct.on", { timeout: 10_000 })
    server.reissues = 0
    server.rejected = 0
    await page.goto(`${BASE}/oauth/callback`, { waitUntil: "domcontentloaded" })
    await page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
    await page.waitForSelector(".bb .acct.on", { timeout: 10_000 }).catch(() => {})
    check(!page.url().includes("/login"), "로그인 화면으로 튕기지 않는다")
    check((await page.locator(".bb .acct.on").count()) > 0, "새로 고치지 않아도 로그인한 상태다")
    check(server.rejected === 0, `겹친 재발급이 없다 (재발급 ${server.reissues}번, 거절 ${server.rejected}번)`)
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 액세스 토큰이 만료된 채로 후기 탭을 열어도 내 후기를 알아본다. 최근 후기는 로그인 없이도 볼 수 있어서 서버가 만료된 토큰에
   * 401을 주지 않는다. 먼저 재발급하지 않으면 로그인하지 않은 사람의 목록이 와서 내 후기에 수정과 삭제가 보이지 않았다.
   */
  async staleTokenFeed(browser, kind) {
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url")
    // 브라우저의 시계는 녹화한 날에 멈춰 있다. 어느 날에 돌려도 지난 시각이 되게 한참 옛날로 둔다
    const expired = `${encode({ alg: "HS256" })}.${encode({ sub: "7", exp: 1_000_000_000 })}.scenarios`
    const { server, setup } = fakeMembers({ nickname: "별지기4821", firstToken: expired })
    const { context, page, errors } = await open(browser, kind, { setup })
    await page.waitForSelector(".bb .acct.on", { timeout: 10_000 })
    const sent = []
    page.on("request", (request) => {
      if (request.url().includes("/api/v1/reports/recent") && request.method() === "GET") sent.push(request.headers()["authorization"] ?? null)
    })
    await page.getByRole("tab", { name: "후기", exact: true }).click({ timeout: 5_000 })
    await page.waitForSelector(".bb .feed", { timeout: 10_000 })
    await page.waitForFunction(() => document.querySelector(".bb .feed .feed-skeleton, .bb .feed [aria-busy=true]") === null, null, { timeout: 10_000 }).catch(() => {})
    await page.waitForTimeout(1_000)
    check(sent.length > 0, "최근 후기를 받는다")
    check(sent.every((header) => header === "Bearer scenarios-token"), `만료된 토큰 대신 새로 받은 토큰으로 묻는다: ${sent.join(", ")}`)
    check(server.rejected === 0, `재발급이 겹치지 않는다 (재발급 ${server.reissues}번, 거절 ${server.rejected}번)`)
    check((await page.locator(".bb .acct.on").count()) > 0, "로그인은 그대로다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 이메일 가입은 인증 코드를 받아야 하고, 닉네임 수정과 같은 규칙을 보며, 남이 쓰는 닉네임이면 가입을 보내지 않는다 */
  async register(browser, kind) {
    const { server, setup } = fakeMembers({ nickname: "", taken: ["은하수"], loggedIn: false })
    const { context, page, errors } = await open(browser, kind, { setup })
    await page.locator(".bb .acct").first().click()
    await page.getByRole("button", { name: "처음이면 가입하기" }).click()
    await page.getByLabel("이메일").fill("new@example.com")
    await page.getByLabel("비밀번호").fill("password1!")
    const nickname = page.getByLabel("닉네임")
    const submit = page.locator(".bb .sheet form").getByRole("button", { name: "가입하기" })
    const loginError = () => page.locator(".bb .sheet .login-error").innerText().catch(() => "")

    await nickname.fill("밤하늘 산책")
    await submit.click()
    await settle(page, 300)
    check((await loginError()).includes("인증 코드를 받아"), "인증 코드를 받기 전에는 가입을 보내지 않는다")
    await page.getByRole("button", { name: "인증 코드 받기" }).click()
    const codeInput = page.getByLabel("인증 코드")
    await codeInput.waitFor({ timeout: 5_000 })
    check(server.codes.join() === "new@example.com", "적은 이메일로 인증 코드를 보낸다")
    check(/다시 받기 \d+초/.test(await page.locator(".bb .sheet .code-row .btn").innerText()), "다시 받기는 1분을 기다리게 한다")
    const agree = page.getByLabel("만 14세 이상이고 이용약관과 개인정보처리방침에 동의해요")
    check(!(await agree.isChecked()), "약관 동의 칸은 비어 있다")
    await agree.check()
    await codeInput.fill("000000")
    await submit.click()
    await settle(page, 600)
    check((await loginError()).includes("인증 코드가 맞지 않거나"), "코드가 틀리면 그렇다고 알린다")
    check(server.registers.length === 0, "틀린 코드로는 가입되지 않는다")
    // 틀린 코드에 서버가 답한 400은 일부러 낸 것이라 콘솔 오류에서 뺀다
    errors.length = 0
    await codeInput.fill("123456")
    check((await page.locator(".bb .sheet .field-note").innerText()).includes("예고 없이 바꿀 수 있어요"), "가입할 때도 부적절한 닉네임은 예고 없이 바꿀 수 있다고 알린다")

    await nickname.fill("별지기⭐")
    check((await fieldError(page)).includes("한글, 영문"), "쓸 수 없는 글자는 적는 대로 알린다")
    await nickname.fill("별")
    await submit.click()
    await settle(page, 300)
    check((await fieldError(page)).includes("2자 이상"), "가입을 누르면 짧다는 까닭을 적는다")
    await nickname.fill("은하수")
    await waitFieldError(page, "이미 다른 분")
    check((await fieldError(page)).includes("이미 다른 분이 쓰는"), "남이 쓰는 닉네임은 미리 알린다")
    await submit.click()
    await settle(page, 600)
    check(server.registers.length === 0, "규칙에 어긋나거나 남이 쓰는 닉네임으로는 가입을 보내지 않는다")

    await nickname.fill(" 밤하늘 산책 ")
    await agree.uncheck()
    await submit.click()
    await settle(page, 300)
    check((await loginError()).includes("약관 동의 칸을 눌러 주세요"), "약관에 동의하지 않으면 동의 칸을 누르라고 알린다")
    check(server.registers.length === 0, "약관에 동의하지 않으면 가입을 보내지 않는다")
    await agree.check()
    await submit.click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 10_000 })
    check(server.registers.map((body) => body.nickname).join() === "밤하늘 산책", "앞뒤 공백을 뗀 닉네임으로 가입한다")
    check(server.registers[0]?.emailCode === "123456", "받은 인증 코드를 함께 보낸다")
    check(server.registers[0]?.agreedToTerms === true, "약관에 동의했다고 함께 보낸다")
    check((await page.locator(".bb .acct.on").innerText()).includes("밤하늘 산책님"), "가입하면 그 닉네임으로 로그인된다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 로그인 창의 소셜 로그인 고지에서 이용약관을 열고, 돌아가기로 첫 화면에 온다 */
  async terms(browser, kind) {
    const { setup } = fakeMembers({ nickname: "", loggedIn: false })
    const { context, page, errors } = await open(browser, kind, { setup })
    await page.locator(".bb .acct").first().click()
    await page.locator(".bb .sheet .login-terms").getByRole("link", { name: "이용약관" }).click()
    await page.waitForURL("**/terms")
    check(await page.getByRole("heading", { name: "이용약관" }).isVisible(), "로그인 창에서 이용약관이 열린다")
    const text = await page.locator("main").innerText()
    check(text.includes("시행일") && text.includes("contact@byeolbolil.com"), "시행일과 문의 메일 주소가 보인다")
    await page.getByRole("link", { name: "개인정보처리방침" }).first().click()
    await page.waitForURL("**/privacy")
    check(await page.getByRole("heading", { name: "개인정보처리방침" }).isVisible(), "약관에서 개인정보처리방침으로 넘어간다")
    await page.goBack()
    await page.waitForURL("**/terms")
    await page.getByRole("link", { name: "별볼일로 돌아가기" }).click()
    await page.waitForSelector(".bb .tonight .sky-text h1")
    check(true, "돌아가기를 누르면 첫 화면이 열린다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 장소 탭의 편의 정보. 서버가 확인한 항목만 줄로 보이고, 확인하지 못한 항목(여기서는 주차)은 줄이 없다.
   * 녹화본에는 편의 정보가 없어서 응답을 고쳐 만든다
   */
  async amenities(browser, kind) {
    const amenities = { restroom: "LOCKED_AT_NIGHT", overnight: "NO_CAMPING_COOKING", checkedOn: "2026-11-26" }
    const setup = (context) =>
      context.route(/\/api\/v1\/recommendations\/(tonight|nights\/)/, async (route) => {
        const body = await tape.json(route)
        if (body?.data?.places?.length) body.data.places[0].amenities = amenities
        await route.fulfill({ json: body, headers: { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" } })
      })
    const { context, page, errors } = await open(browser, kind, { setup })
    const tabs = page.locator(".bb .card-tabs").first()
    await tabs.getByRole("tab", { name: "장소" }).click()
    const box = page.locator(".bb .about-amenities").first()
    await box.waitFor({ timeout: 10_000 })
    const text = (await box.innerText()).replace(/\s+/g, " ")
    check(text.includes("화장실 밤에는 잠겨요"), `화장실 줄이 보인다: ${text}`)
    check(text.includes("밤샘 야영과 취사는 안 돼요"), "밤샘 줄이 보인다")
    check(!text.includes("주차"), "확인하지 못한 주차는 줄이 없다")
    check(text.includes("2026.11.26 확인"), "확인한 날이 보인다")
    check((await box.locator("svg").count()) === 0, "아이콘 없이 짧은 줄로 보인다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 로그인 창에서 개인정보처리방침을 열고, 돌아가기로 첫 화면에 온다 */
  async privacy(browser, kind) {
    const { setup } = fakeMembers({ nickname: "", loggedIn: false })
    const { context, page, errors } = await open(browser, kind, { setup })
    await page.locator(".bb .acct").first().click()
    await page.locator(".bb .sheet").getByRole("link", { name: "개인정보처리방침" }).click()
    await page.waitForURL("**/privacy")
    check(await page.getByRole("heading", { name: "개인정보처리방침" }).isVisible(), "로그인 창에서 개인정보처리방침이 열린다")
    check((await page.locator("main").innerText()).includes("contact@byeolbolil.com"), "문의 메일 주소가 보인다")
    await page.getByRole("link", { name: "별볼일로 돌아가기" }).click()
    await page.waitForSelector(".bb .tonight .sky-text h1")
    check(true, "돌아가기를 누르면 첫 화면이 열린다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 다녀온 명소에 후기를 남긴다. 장소 화면의 후기 카드를 누르면 후기 화면이 열리고, 로그인하지 않았으면 "후기 남기기"에서
   * 로그인 창이 먼저 뜬 뒤 후기 시트가 이어서 열린다. 남긴 후기는 후기 화면 맨 위에 닉네임과 함께 보이고, 목록에서 바로
   * 고치고 지운다. 위에 연 시트는 뒤로 가기로 닫혀 후기 화면으로 돌아오고, 한 번 더 뒤로 가면 후기 화면이 닫힌다.
   */
  async report(browser, kind) {
    const tonight = tapeTonight()
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL", loggedIn: false })
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      nickname: "별지기",
      seed: [{ nickname: "지나가는 사람", nightDate: addDays(tonight, -2), outcome: "CLEAR", conditions: ["STREETLIGHTS"] }],
    })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
      },
    })
    const card = page.locator(".bb .place-view .review-card")
    await card.waitFor({ timeout: 15_000 })
    const cardText = await card.innerText()
    check(cardText.includes("후기 1개") && cardText.includes("지나가는 사람"), `장소 화면의 후기 카드에 후기 수와 가장 최근 후기가 보인다 (${cardText.replace(/\s+/g, " ")})`)

    const screen = await openReviews(page)
    const items = screen.locator(".review")
    check((await items.count()) === 1, "후기 화면에 다른 사람이 남긴 후기가 보인다")
    check((await items.first().locator(".review-who").innerText()).startsWith("지나가는 사람"), "닉네임이 후기 첫 줄에 있다")
    check((await items.first().getByRole("button", { name: "수정", exact: true }).count()) === 0, "남의 후기에는 수정이 없다")

    await screen.getByRole("button", { name: "후기 남기기" }).click()
    const sheet = page.locator(".bb .sheet")
    await page.getByLabel("이메일").waitFor({ timeout: 5_000 })
    check((await sheet.innerText()).includes("로그인"), "로그인하지 않았으면 로그인 창이 먼저 뜬다")
    await page.getByLabel("이메일").fill("star@example.com")
    await page.getByLabel("비밀번호").fill("password1!")
    await sheet.locator("form").getByRole("button", { name: "로그인" }).click()
    await page.waitForFunction(() => document.querySelector(".bb .sheet-head h2")?.textContent?.includes("다녀온 밤"), null, { timeout: 10_000 }).catch(() => {})
    check((await sheet.innerText()).includes("언제 다녀왔나요?"), "로그인하면 후기 시트가 이어서 열린다")
    check((await sheet.innerText()).includes("이런 일도 있었나요? (선택)"), "현장 사정은 골라도 되고 안 골라도 된다고 적는다")

    // 저장하기 전에는 고른 것이 없어 남길 수 없다
    await sheet.getByRole("button", { name: "어젯밤" }).click()
    check(await sheet.getByRole("button", { name: "남기기", exact: true }).isDisabled(), "별이 보였는지 고르기 전에는 남길 수 없다")
    await sheet.getByRole("button", { name: "그럭저럭 보였어요" }).click()
    await sheet.getByRole("button", { name: "길이 얼었어요" }).click()
    await sheet.getByRole("button", { name: "남기기", exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 5_000 }).catch(() => {})
    check((await sheetCount(page)) === 0 && (await screen.isVisible()), "남기면 시트가 닫히고 후기 화면으로 돌아온다")
    const put = reports.server.puts[0]
    check(
      put?.nightDate === addDays(tonight, -1) && put?.outcome === "PARTLY" && put?.conditions?.join() === "ICY_ROAD",
      `고른 밤과 고른 것으로 남긴다 ${JSON.stringify(put)}`,
    )
    await page.waitForFunction(() => document.querySelectorAll(".bb .reviews .review").length === 2, null, { timeout: 5_000 }).catch(() => {})
    const first = await items.first().innerText().catch(() => "")
    check(first.includes("별지기") && first.includes("그럭저럭 보였어요") && first.includes("어젯밤"), `남긴 후기가 후기 화면 맨 위에 보인다 (${first.replace(/\s+/g, " ")})`)
    check(first.includes("길이 얼었어요"), "현장 사정도 함께 보인다")

    // 내 후기의 고치기는 그 밤으로 시트를 열고, 고른 것이 그대로다
    await items.first().getByRole("button", { name: "수정", exact: true }).click()
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 5_000 })
    await page.waitForFunction(() => document.querySelector('.bb .sheet [aria-label="별이 보였나요?"] [aria-pressed="true"]'), null, { timeout: 3_000 }).catch(() => {})
    check((await sheet.getByRole("button", { name: "어젯밤" }).getAttribute("aria-pressed")) === "true", "고치기는 그 후기의 밤으로 연다")
    check((await sheet.getByRole("button", { name: "그럭저럭 보였어요" }).getAttribute("aria-pressed")) === "true", "고치기로 열면 고른 것이 그대로 보인다")
    check((await sheet.getByRole("button", { name: "길이 얼었어요" }).getAttribute("aria-pressed")) === "true", "현장 사정도 그대로다")
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0 && (await screen.isVisible().catch(() => false)), "후기 시트는 뒤로 가기로 닫히고 후기 화면이 남는다")

    // 지우기는 한 번 더 묻고 지운다
    await items.first().getByRole("button", { name: "삭제", exact: true }).click()
    check(reports.server.deletes.length === 0, "지우기를 한 번 누르면 아직 지우지 않는다")
    await items.first().getByRole("button", { name: "삭제", exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .reviews .review").length === 1, null, { timeout: 5_000 }).catch(() => {})
    check(reports.server.deletes.length === 1 && (await items.count()) === 1, "지우면 후기 화면에서 빠진다")

    await page.goBack()
    await settle(page, 600)
    check((await page.locator(".bb .reviews").count()) === 0 && page.url().startsWith(BASE), "후기 화면은 뒤로 가기로 닫힌다")
    check((await card.innerText().catch(() => "")).includes("후기 1개"), "장소 화면의 후기 카드도 지운 것을 반영한다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 로그인하지 않고 '후기 남기기'를 눌러 소셜로 처음 가입하면, 돌아와서 닉네임 시트가 먼저 뜨고 닫으면 후기 시트가 이어서 열린다.
   * 닉네임 시트가 후기 시트를 덮어써서 후기 시트가 끝내 열리지 않던 버그를 다시 밟는다.
   */
  async reportWelcome(browser, kind) {
    const members = fakeMembers({ nickname: "별지기4821", loggedIn: false, socialSignup: true })
    const reports = fakeReports({ now: tapeNow, origin: BASE, nickname: "별지기4821" })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
      },
    })
    const section = await openReviews(page)
    await section.getByRole("button", { name: "후기 남기기" }).click()
    const sheet = page.locator(".bb .sheet")
    await sheet.locator('[data-provider="kakao"]').click()

    const input = page.locator(".bb .sheet #nickname")
    await input.waitFor({ timeout: 90_000 })
    check((await input.inputValue()) === "별지기4821", "처음 가입했으면 닉네임 시트가 먼저 뜬다")
    await sheet.getByRole("button", { name: "이대로 시작" }).click()
    await page.waitForFunction(() => document.querySelector(".bb .sheet")?.textContent?.includes("언제 다녀왔나요?"), null, { timeout: 5_000 }).catch(() => {})
    check((await sheet.innerText().catch(() => "")).includes("언제 다녀왔나요?"), "닉네임을 정하면 후기 시트가 이어서 열린다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 좋은 밤 알림을 켜고 끈다. 켜면 이 기기를 구독해 서버에 등록하고 화면 설정의 기준을 함께 저장한다. 켠 채로 화면 설정을
   * 바꾸면 알림 설정에도 들어가고, 로그아웃하면 이 기기의 구독을 지운다.
   */
  async alertsOnOff(browser, kind) {
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const alerts = fakeAlerts({ origin: BASE, device: "ready" })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await alerts.setup(context)
        await answerAsDefaultCriteria(context, "preferBefore=00%3A00")
        await context.route("**/api/v1/bookmarks**", (route) =>
          route.fulfill({
            status: 200,
            contentType: "application/json",
            headers: { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" },
            body: JSON.stringify({ success: true, status: 200, message: "scenarios", data: [SAVED_SPOT] }),
          }),
        )
      },
    })
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    const sheet = await openSettings(page)
    const toggle = sheet.getByRole("group", { name: "좋은 밤 알림" })
    check((await toggle.getByRole("button", { name: "끄기" }).getAttribute("aria-pressed")) === "true", "처음에는 알림이 꺼져 있다")
    check((await sheet.getByRole("group", { name: "어떤 밤을 알릴까요?" }).count()) === 0, "꺼져 있으면 기준 등급을 고르는 칸이 없다")

    await toggle.getByRole("button", { name: "켜기" }).click()
    await page.waitForFunction(() => document.querySelector('.bb .sheet [aria-label="어떤 밤을 알릴까요?"]'), null, { timeout: 10_000 }).catch(() => {})
    check((await toggle.getByRole("button", { name: "켜기" }).getAttribute("aria-pressed")) === "true", "켜기를 누르면 켜진다")
    check(alerts.server.registers.length === 1 && alerts.server.registers[0].keys?.p256dh, "이 기기의 구독을 서버에 등록한다")
    const first = alerts.server.puts.at(-1)
    check(first?.enabled === true && first.minLevel === "GOOD" && first.minClearHours === 3 && first.preferBefore === "02:00", `화면 설정의 기준을 함께 저장한다 ${JSON.stringify(first)}`)

    await sheet.getByRole("button", { name: "3시간 이상 맑은 밤만" }).click()
    await settle(page, 400)
    check(alerts.server.puts.at(-1)?.minLevel === "STRONG", "기준 등급을 바꾸면 저장한다")

    await sheet.getByRole("button", { name: "자정", exact: true }).click()
    await settle(page, 1500)
    check(alerts.server.puts.at(-1)?.preferBefore === "00:00", "켠 채로 화면 설정을 바꾸면 알림 설정의 기준도 바뀐다")
    check(alerts.server.puts.at(-1)?.minLevel === "STRONG", "기준을 맞출 때 고른 등급을 그대로 둔다")

    await toggle.getByRole("button", { name: "끄기" }).click()
    await settle(page, 400)
    check(alerts.server.puts.at(-1)?.enabled === false, "끄기를 누르면 서버에서도 끈다")

    await toggle.getByRole("button", { name: "켜기" }).click()
    await settle(page, 800)
    check(alerts.server.registers.length === 2, "다시 켜면 같은 구독을 다시 등록한다")
    check((await page.evaluate(() => window.__push.subscribes)) === 1, "이미 구독한 기기는 새로 구독하지 않는다")

    await page.keyboard.press("Escape")
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 5_000 })
    await page.locator(".bb .acct.on").click()
    await page.getByRole("menuitem", { name: "로그아웃" }).click()
    await page.getByText("로그아웃했어요").first().waitFor({ timeout: 10_000 })
    check(alerts.server.deletes.length === 1 && alerts.server.deletes[0] === alerts.server.registers[0].endpoint, "로그아웃하면 이 기기의 구독을 서버에서 지운다")
    check((await page.evaluate(() => window.__push.unsubscribes)) === 1, "브라우저의 구독도 끊는다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 후기에 사진을 붙인다. 고른 사진의 촬영 정보를 읽어 보여 주고, 고른 장비가 없으면 그 기종과 렌즈로 묶음을 만들자고 한다.
   * 사진을 고르면 글 칸이 열린다. 올린 사진은 긴 변 2048px JPEG와 480px 작은 사진이고 위치 정보가 없다.
   * 장소 화면에는 작은 사진과 장비, 촬영 정보, 접힌 글이 보이고, 누르면 크게 열리며 뒤로 가기로 닫힌다.
   */
  async reportPhoto(browser, kind) {
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const reports = fakeReports({ now: tapeNow, origin: BASE, nickname: "별지기" })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
      },
    })
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    const section = await openReviews(page)
    await section.getByRole("button", { name: "후기 남기기" }).click()
    const sheet = page.locator(".bb .sheet")
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 10_000 })
    check((await sheet.getByLabel("사진 설명 적기").count()) === 0, "사진을 고르기 전에는 글 칸이 없다")
    await sheet.getByRole("button", { name: "어젯밤" }).click()
    await sheet.getByRole("button", { name: "잘 보였어요" }).click()
    await sheet.getByLabel("사진이나 영상 고르기").setInputFiles({ name: "DSC01234.JPG", mimeType: "image/jpeg", buffer: STAR_PHOTO })
    await sheet.locator(".media-shot").waitFor({ timeout: 15_000 }).catch(() => {})
    const shot = await sheet.locator(".media-shot").innerText().catch(() => "")
    check(
      shot.includes("SONY ILCE-7M4") && shot.includes("14mm") && shot.includes("f/1.8") && shot.includes("15초") && shot.includes("ISO 3200"),
      `고른 사진의 촬영 정보를 읽어 보여 준다 (${shot})`,
    )
    const suggest = sheet.getByRole("button", { name: "'SONY ILCE-7M4 + FE 14mm F1.8 GM' 장비로 저장" })
    check(await suggest.isVisible().catch(() => false), "고른 장비가 없으면 촬영 정보로 장비를 만들자고 한다")
    await suggest.click().catch(() => {})
    await sheet.locator('.gear-chips button[aria-pressed="true"]').waitFor({ timeout: 5_000 }).catch(() => {})
    const gear = reports.server.gears[0]
    check(gear?.body === "SONY ILCE-7M4" && gear?.lens === "FE 14mm F1.8 GM", `제안한 장비는 기종과 렌즈로 만든다 ${JSON.stringify(gear)}`)
    check((await pressedGear(sheet)) === gear?.name, "만든 장비가 바로 골라진다")
    const textBox = sheet.getByLabel("사진 설명 적기")
    check(await textBox.isVisible().catch(() => false), "사진을 고르면 글 칸이 열린다")
    const longText = "주차장 왼쪽 끝이 가장 어두웠어요.\n은하수가 머리 위로 지나갔어요.\n바람이 세서 삼각대가 흔들렸어요.\n장갑을 꼭 챙기세요."
    await textBox.fill(longText).catch(() => {})
    await sheet.getByRole("button", { name: "남기기", exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 20_000 }).catch(() => {})
    check((await sheetCount(page)) === 0, "남기면 시트가 닫힌다")

    check(reports.server.puts[0]?.text === longText, "글을 후기와 함께 남긴다")
    const create = reports.server.creates[0]
    check(
      create?.kind === "PHOTO" && create?.contentType === "image/jpeg" && create?.width === 2048 && create?.height === 1365,
      `사진은 긴 변 2048px JPEG로 올린다 ${JSON.stringify(create && { ...create, shot: undefined })}`,
    )
    check(
      create?.shot?.camera === "SONY ILCE-7M4" && create?.shot?.lens === "FE 14mm F1.8 GM" && create?.shot?.iso === 3200 &&
        create?.shot?.exposureSeconds === 15 && create?.shot?.fNumber === 1.8 && create?.shot?.focalLengthMm === 14,
      `촬영 정보를 사진마다 남긴다 ${JSON.stringify(create?.shot)}`,
    )
    check(create?.gearSetId === gear?.gearSetId, "고른 장비 묶음을 함께 보낸다")
    const stored = [...reports.server.objects.entries()]
    const main = stored.find(([key]) => /\d+\.jpg$/.test(key))?.[1]
    const thumb = stored.find(([key]) => key.endsWith("-s.jpg"))?.[1]
    const mainSize = main ? jpegSize(main.body) : null
    const thumbSize = thumb ? jpegSize(thumb.body) : null
    check(mainSize?.width === 2048 && mainSize?.height === 1365 && main.body.length <= 3 * 1024 * 1024, `올라간 사진이 2048x1365이고 3MB 안이다 ${JSON.stringify(mainSize)}`)
    check(main && !hasExif(main.body), "다시 저장한 사진에는 위치 정보를 포함한 EXIF가 없다")
    check(thumbSize && Math.max(thumbSize.width, thumbSize.height) === 480, `작은 사진은 긴 변 480px이다 ${JSON.stringify(thumbSize)}`)
    check(main?.contentType === "image/jpeg" && thumb?.contentType === "image/jpeg", "저장소에 JPEG 형식으로 올린다")
    check(main && !main.credentials, "저장소에는 로그인 정보를 보내지 않는다")
    check(reports.server.completes.length === 1, "두 파일을 올린 뒤 완료를 알린다")

    const item = section.locator(".review").first()
    await item.locator(".report-thumb img").waitFor({ timeout: 10_000 }).catch(() => {})
    await page.waitForFunction(() => document.querySelector(".bb .report-thumb img")?.naturalWidth > 0, null, { timeout: 5_000 }).catch(() => {})
    check((await item.locator(".report-thumb img").evaluate((img) => img.naturalWidth).catch(() => 0)) === 480, "장소 화면에 작은 사진이 보인다")
    const gearLine = await item.locator(".report-gear").innerText().catch(() => "")
    check(gearLine.includes("SONY ILCE-7M4 + FE 14mm F1.8 GM") && gearLine.includes("ISO 3200"), `사진 옆에 장비와 촬영 정보가 짧게 보인다 (${gearLine})`)
    const text = item.locator(".report-text")
    const folded = await text.evaluate((node) => node.scrollHeight > node.clientHeight + 2).catch(() => false)
    check((await text.getAttribute("aria-expanded").catch(() => null)) === "false" && folded, "긴 글은 앞 세 줄만 보인다")
    await text.click().catch(() => {})
    const unfolded = await text.evaluate((node) => node.scrollHeight <= node.clientHeight + 2).catch(() => false)
    check((await text.getAttribute("aria-expanded").catch(() => null)) === "true" && unfolded, "누르면 글 전체가 열린다")

    await item.locator(".report-thumb").first().click()
    const big = page.locator(".bb .sheet .media-view img")
    await big.waitFor({ timeout: 5_000 }).catch(() => {})
    await page.waitForFunction(() => document.querySelector(".bb .sheet .media-view img")?.naturalWidth > 0, null, { timeout: 5_000 }).catch(() => {})
    check((await big.evaluate((img) => img.naturalWidth).catch(() => 0)) === 2048, "작은 사진을 누르면 큰 사진이 열린다")
    const caption = await page.locator(".bb .sheet .media-view figcaption").innerText().catch(() => "")
    check(caption.includes("SONY ILCE-7M4 + FE 14mm F1.8 GM") && caption.includes("ISO 3200") && caption.includes("은하수"), "크게 보면 장비, 촬영 정보, 글이 함께 보인다")
    check((await page.locator(".bb .sheet").getByRole("button", { name: "신고" }).count()) === 0, "내 사진에는 신고 버튼이 없다")
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0 && (await section.isVisible().catch(() => false)), "크게 본 사진은 뒤로 가기로 닫히고 후기 화면이 남는다")

    // 고치기로 다시 열면 붙은 사진과 글이 그대로 있다
    await item.getByRole("button", { name: "수정", exact: true }).click()
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 5_000 })
    await settle(page, 400)
    check((await sheet.locator(".media-pick li").count()) === 1, "다시 열면 붙은 사진이 보인다")
    check((await sheet.getByLabel("사진 설명 적기").inputValue().catch(() => "")) === longText, "적은 글도 그대로다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 로그인하지 않고 켜기를 누르면 로그인 창이 먼저 뜨고, 로그인하면 설정으로 돌아온다. 권한은 그 뒤 켜기를 다시 누를 때 묻는다 */
  async alertsNeedLogin(browser, kind) {
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL", loggedIn: false })
    const alerts = fakeAlerts({ origin: BASE, device: "ready" })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await alerts.setup(context)
      },
    })
    const sheet = await openSettings(page)
    await sheet.getByRole("group", { name: "좋은 밤 알림" }).getByRole("button", { name: "켜기" }).click()
    await page.getByLabel("이메일").waitFor({ timeout: 5_000 })
    check((await page.locator(".bb .sheet").innerText()).includes("좋은 밤을 알려"), "로그인 창이 왜 로그인해야 하는지 알린다")
    check(alerts.server.keyRequests === 0 && (await page.evaluate(() => window.__push.subscribes)) === 0, "로그인하기 전에는 구독하지 않는다")
    await page.getByLabel("이메일").fill("star@example.com")
    await page.getByLabel("비밀번호").fill("password1!")
    await page.locator(".bb .sheet form").getByRole("button", { name: "로그인" }).click()
    await page.waitForFunction(() => document.querySelector('.bb .sheet [aria-label="좋은 밤 알림"]'), null, { timeout: 10_000 }).catch(() => {})
    check((await page.locator('.bb .sheet [aria-label="좋은 밤 알림"]').count()) === 1, "로그인하면 설정 시트로 돌아온다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 영상을 붙인다. 이 브라우저에서 재생되는지 시험하고 첫 화면을 떠서 함께 올린다. 재생되지 않는 영상은 까닭을 적고 올리지 않는다.
   * 장소 화면에서는 소리 없이 반복해 틀고, 누르면 크게 열어 소리와 함께 본다.
   */
  async reportVideo(browser, kind) {
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const reports = fakeReports({ now: tapeNow, origin: BASE, nickname: "별지기" })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
      },
    })
    const clip = await recordedClip(browser)
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    const section = await openReviews(page)
    await section.getByRole("button", { name: "후기 남기기" }).click()
    const sheet = page.locator(".bb .sheet")
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 10_000 })
    await sheet.getByRole("button", { name: "어젯밤" }).click()
    await sheet.getByRole("button", { name: "잘 보였어요" }).click()
    await sheet.getByLabel("사진이나 영상 고르기").setInputFiles([
      { name: "timelapse.mp4", mimeType: "video/mp4", buffer: clip },
      { name: "IMG_0001.MOV", mimeType: "video/quicktime", buffer: Buffer.from("this is not a movie") },
    ])
    await page.waitForFunction(() => document.querySelectorAll('.bb .sheet .media-pick li[data-status="preparing"]').length === 0, null, { timeout: 20_000 }).catch(() => {})
    const bad = await sheet.locator('.media-pick li[data-status="problem"]').first().innerText().catch(() => "")
    check(bad.includes("재생되지 않아요") && bad.includes("호환 형식"), `재생되지 않는 영상은 호환 형식으로 다시 저장하라고 한다 (${bad.replace(/\s+/g, " ")})`)
    check(
      (await sheet.locator('.media-pick li[data-status="ready"] img').count()) === 1 &&
        (await sheet.locator('.media-pick li[data-status="problem"]').count()) === 1,
      "재생되는 영상은 첫 화면이 보이고, 재생되지 않는 것만 까닭이 붙는다",
    )
    check(await sheet.getByLabel("사진 설명 적기").isVisible().catch(() => false), "영상을 골라도 글 칸이 열린다")
    await sheet.getByRole("button", { name: "남기기", exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 20_000 }).catch(() => {})

    check(reports.server.creates.length === 1, "재생되지 않는 영상은 올리지 않는다")
    const create = reports.server.creates[0]
    check(
      create?.kind === "VIDEO" && create?.contentType === "video/mp4" && create?.size === clip.length && create?.durationSeconds > 0.1 && create?.durationSeconds < 5,
      `영상은 원본 크기 그대로 길이와 함께 올린다 ${JSON.stringify(create)}`,
    )
    const stored = [...reports.server.objects.entries()]
    const main = stored.find(([key]) => key.endsWith(".mp4"))?.[1]
    const poster = stored.find(([key]) => key.endsWith("-s.jpg"))?.[1]
    check(clip.includes(Buffer.from(CLIP_LOCATION, "latin1")), "고른 영상에는 촬영 위치가 들어 있다")
    check(
      main?.contentType === "video/mp4" && main?.body.length === clip.length && !main?.body.includes(Buffer.from(CLIP_LOCATION, "latin1")),
      "저장소에는 촬영 위치를 지운 같은 크기의 영상을 올린다",
    )
    // 위치 상자만 지웠으므로 나머지 바이트는 고른 영상과 같다
    const differing = main ? [...clip].filter((byte, i) => main.body[i] !== byte).length : -1
    check(differing > 0 && differing <= CLIP_LOCATION.length + 8, `영상은 다시 인코딩하지 않는다 (바뀐 바이트 ${differing})`)
    const posterSize = poster ? jpegSize(poster.body) : null
    check(poster?.contentType === "image/jpeg" && posterSize && Math.max(posterSize.width, posterSize.height) <= 480, `첫 화면을 JPEG로 떠서 함께 올린다 ${JSON.stringify(posterSize)}`)

    const thumb = section.locator(".review .report-thumb video").first()
    await thumb.waitFor({ timeout: 10_000 }).catch(() => {})
    const loop = await thumb.evaluate((video) => ({ muted: video.muted, loop: video.loop, autoplay: video.autoplay })).catch(() => null)
    check(loop?.muted && loop?.loop && loop?.autoplay, `장소 화면에서는 소리 없이 반복해 튼다 ${JSON.stringify(loop)}`)
    await section.locator(".review .report-thumb").first().click()
    const big = page.locator(".bb .sheet .media-view video")
    await big.waitFor({ timeout: 5_000 }).catch(() => {})
    const opened = await big.evaluate((video) => ({ muted: video.muted, controls: video.controls })).catch(() => null)
    check(opened && !opened.muted && opened.controls, `누르면 크게 열어 소리와 함께 본다 ${JSON.stringify(opened)}`)
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0, "크게 본 영상도 뒤로 가기로 닫힌다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 북마크한 곳이 없으면 켜지 않고 먼저 북마크하라고 알린다 */
  async alertsNoPlaces(browser, kind) {
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const alerts = fakeAlerts({ origin: BASE, device: "ready" })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await alerts.setup(context)
      },
    })
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    const sheet = await openSettings(page)
    await sheet.getByRole("group", { name: "좋은 밤 알림" }).getByRole("button", { name: "켜기" }).click()
    await page.waitForFunction(() => document.querySelector(".bb .sheet .alert-notice"), null, { timeout: 5_000 }).catch(() => {})
    check((await sheet.locator(".alert-notice").innerText().catch(() => "")).includes("먼저 장소를 북마크"), "저장한 장소가 없으면 저장하라고 알린다")
    check(alerts.server.registers.length === 0 && alerts.server.puts.length === 0, "켜지 않는다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 홈 화면에 추가하지 않은 아이폰 사파리에서는 권한을 묻지 않고 홈 화면에 추가하는 법을 알린다 */
  async alertsIphoneTab(browser, kind) {
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const alerts = fakeAlerts({ origin: BASE, device: "iphone-tab" })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await alerts.setup(context)
        await context.route("**/api/v1/bookmarks**", (route) =>
          route.fulfill({
            status: 200,
            contentType: "application/json",
            headers: { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" },
            body: JSON.stringify({ success: true, status: 200, message: "scenarios", data: [SAVED_SPOT] }),
          }),
        )
      },
    })
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    const sheet = await openSettings(page)
    await sheet.getByRole("group", { name: "좋은 밤 알림" }).getByRole("button", { name: "켜기" }).click()
    await page.waitForFunction(() => document.querySelector(".bb .sheet .alert-notice"), null, { timeout: 5_000 }).catch(() => {})
    check((await sheet.locator(".alert-notice").innerText().catch(() => "")).includes("홈 화면에 추가"), "홈 화면에 추가하는 법을 알린다")
    check(alerts.server.keyRequests === 0 && alerts.server.registers.length === 0, "구독하지 않는다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 다른 사람이 올린 사진을 크게 열어 신고한다. 로그인하지 않았으면 로그인 창이 먼저 뜬다. 사유는 내용이 부적절한 것만 있다.
   * 같은 사진을 두 번 신고하면 이미 신고했다고 알린다.
   */
  async reportFlag(browser, kind) {
    const tonight = tapeTonight()
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL", loggedIn: false })
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      nickname: "별지기",
      seedImage: STAR_PHOTO,
      seed: [
        {
          nickname: "지나가는 사람",
          nightDate: addDays(tonight, -1),
          outcome: "CLEAR",
          text: "은하수가 잘 보였어요",
          media: [
            {
              mediaId: 9001,
              kind: "PHOTO",
              url: "https://img.fake-r2.test/seed/9001.jpg",
              thumbUrl: "https://img.fake-r2.test/seed/9001-s.jpg",
              contentType: "image/jpeg",
              width: 3000,
              height: 2000,
              durationSeconds: null,
              shot: { camera: "Galaxy S24 Ultra", lens: null, iso: 1600, exposureSeconds: 10, fNumber: 1.7, focalLengthMm: 6.3 },
              gear: { name: "S24 Ultra 맨손", body: "Galaxy S24 Ultra", lens: null, extras: null },
              hidden: false,
            },
          ],
        },
      ],
    })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
      },
    })
    const section = await openReviews(page)
    const item = section.locator(".review").first()
    await item.locator(".report-thumb").waitFor({ timeout: 10_000 }).catch(() => {})
    check((await item.locator(".report-gear").innerText().catch(() => "")).includes("S24 Ultra 맨손"), "다른 사람의 사진 옆에 장비가 보인다")
    check((await item.locator(".report-text").innerText().catch(() => "")) === "은하수가 잘 보였어요", "짧은 글은 접지 않고 다 보인다")
    await item.locator(".report-thumb").first().click()
    const sheet = page.locator(".bb .sheet")
    await sheet.locator(".media-view").waitFor({ timeout: 5_000 })
    await sheet.getByRole("button", { name: "신고" }).click()
    await page.getByLabel("이메일").waitFor({ timeout: 5_000 }).catch(() => {})
    check(await page.getByLabel("이메일").isVisible().catch(() => false), "로그인하지 않고 신고하면 로그인 창이 뜬다")
    await page.getByLabel("이메일").fill("star@example.com")
    await page.getByLabel("비밀번호").fill("password1!")
    await sheet.locator("form").getByRole("button", { name: "로그인" }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 10_000 }).catch(() => {})

    await item.locator(".report-thumb").first().click()
    await sheet.locator(".media-view").waitFor({ timeout: 5_000 })
    await sheet.getByRole("button", { name: "신고" }).click()
    const reasons = await sheet.getByRole("group", { name: "신고 사유" }).innerText().catch(() => "")
    check(
      ["관계없는 사진", "광고", "욕설", "불쾌한 사진", "사유지나 개인 위치"].every((label) => reasons.includes(label)) && !reasons.includes("장비"),
      `사유는 내용이 부적절한 것만 고른다 (${reasons.replace(/\s+/g, " ")})`,
    )
    await sheet.getByRole("button", { name: "광고", exact: true }).click()
    await page.getByText("신고했어요").first().waitFor({ timeout: 5_000 }).catch(() => {})
    check(reports.server.flags.length === 1 && reports.server.flags[0].mediaId === 9001 && reports.server.flags[0].reason === "AD", `고른 사유로 신고한다 ${JSON.stringify(reports.server.flags)}`)
    check(await page.getByText("신고했어요").first().isVisible().catch(() => false), "신고했다고 알린다")
    await sheet.getByRole("button", { name: "신고" }).click()
    await sheet.getByRole("button", { name: "욕설", exact: true }).click()
    await page.getByText("이미 신고한 사진이에요").first().waitFor({ timeout: 5_000 }).catch(() => {})
    check(await page.getByText("이미 신고한 사진이에요").first().isVisible().catch(() => false), "같은 사진을 또 신고하면 이미 신고했다고 알린다")
    // 두 번째 신고의 409는 브라우저가 실패한 요청으로 적는다. 화면이 받아 처리하는 응답이다
    const unexpected = errors.filter((message) => !/status of 409/.test(message))
    check(unexpected.length === 0, `콘솔 오류가 없다 ${unexpected.join(" / ")}`)
    await context.close()
  },

  /**
   * 장소 화면의 후기 카드. 북마크와 공유가 한 줄에 있고 그 아래에 폭을 다 쓰는 후기 카드가 있다. 후기가 없으면 첫 후기를
   * 남기라고 하고, 있으면 최근 사진과 후기 수가 보인다. 후기 화면에서는 오래된 후기를 해와 달로 적는다.
   */
  async reviewCard(browser, kind) {
    const tonight = tapeTonight()
    const empty = fakeReports({ now: tapeNow, origin: BASE })
    let opened = await open(browser, kind, { setup: (context) => empty.setup(context) })
    let page = opened.page
    const card = page.locator(".bb .place-view .review-card")
    await card.waitFor({ timeout: 15_000 })
    check((await card.innerText()).includes("첫 후기를 남겨 보세요") && (await card.locator(".review-card-icon svg").count()) === 1, "후기가 없으면 카메라와 첫 후기를 남기라는 말이 보인다")
    const actions = page.locator(".bb .place-view .place-actions")
    const save = actions.getByRole("button", { name: "북마크", exact: true })
    const share = actions.getByRole("button", { name: "공유", exact: true })
    const [saveBox, shareBox, cardBox] = await Promise.all([save.boundingBox(), share.boundingBox(), card.boundingBox()])
    check(saveBox && shareBox && Math.abs(saveBox.y - shareBox.y) < 2, "북마크와 공유가 한 줄에 있다")
    check(cardBox && shareBox && cardBox.y > shareBox.y + shareBox.height - 1, "후기 줄은 그 아래에 있다")
    const width = await page.locator(".bb .place-view").evaluate((node) => node.getBoundingClientRect().width)
    check(cardBox && Math.abs(cardBox.width - width) < 2, `후기 카드는 폭을 다 쓴다 (${cardBox?.width} / ${width})`)
    let screen = await openReviews(page)
    check((await screen.locator(".reviews-empty").innerText().catch(() => "")).includes("첫 후기를 남겨 보세요"), "후기 화면도 비어 있으면 첫 후기를 남기라고 한다")
    check(await screen.getByRole("button", { name: "후기 남기기" }).isVisible(), "후기 화면 아래에 늘 후기 남기기가 있다")
    await page.keyboard.press("Escape")
    await page.waitForFunction(() => !document.querySelector(".bb .reviews"), null, { timeout: 3_000 }).catch(() => {})
    check((await page.locator(".bb .reviews").count()) === 0, "Esc로 후기 화면이 닫힌다")
    check(opened.errors.length === 0, `콘솔 오류가 없다 ${opened.errors.join(" / ")}`)
    await opened.context.close()

    const photo = (mediaId) => ({
      mediaId,
      kind: "PHOTO",
      url: `https://img.fake-r2.test/seed/${mediaId}.jpg`,
      thumbUrl: `https://img.fake-r2.test/seed/${mediaId}-s.jpg`,
      contentType: "image/jpeg",
      width: 3000,
      height: 2000,
      durationSeconds: null,
      shot: null,
      gear: null,
      hidden: false,
    })
    const seeded = fakeReports({
      now: tapeNow,
      origin: BASE,
      seedImage: STAR_PHOTO,
      seed: [
        { nickname: "은하수 사냥꾼", nightDate: addDays(tonight, -1), outcome: "CLEAR", text: "주차장 끝이 가장 어두웠어요", media: [photo(9101), photo(9102)] },
        { nickname: "밤산책", nightDate: addDays(tonight, -40), outcome: "PARTLY", media: [photo(9103), photo(9104)] },
        { nickname: "옛날 사람", nightDate: "2023-08-12", outcome: "CLOUDED" },
      ],
    })
    opened = await open(browser, kind, { setup: (context) => seeded.setup(context) })
    page = opened.page
    const filled = page.locator(".bb .place-view .review-card")
    await filled.locator(".review-card-thumbs img").first().waitFor({ timeout: 15_000 })
    const text = await filled.innerText()
    check(text.includes("후기 3개") && text.includes("은하수 사냥꾼") && text.includes("주차장 끝이"), `후기 수와 가장 최근 후기 한 줄이 보인다 (${text.replace(/\s+/g, " ")})`)
    check((await filled.locator(".review-card-thumbs img").count()) === 3, "최근 사진을 세 장까지 보여 준다")
    screen = await openReviews(page)
    const dates = await screen.locator(".review-date").allInnerTexts()
    const [, m, d] = addDays(tonight, -40).split("-").map(Number)
    check(dates.join("|") === `어젯밤|${m}월 ${d}일|2023년 8월`, `다녀온 밤이 늦은 것부터이고 오래된 후기는 해와 달로 적는다 (${dates.join(", ")})`)
    const nameSize = await screen.locator(".review-name").first().evaluate((node) => parseFloat(getComputedStyle(node).fontSize))
    const dateSize = await screen.locator(".review-date").first().evaluate((node) => parseFloat(getComputedStyle(node).fontSize))
    check(nameSize > dateSize, "닉네임이 날짜보다 크다")
    check(opened.errors.length === 0, `콘솔 오류가 없다 ${opened.errors.join(" / ")}`)
    await opened.context.close()
  },

  /**
   * 닉네임 옆의 달과 프로필. 목록과 장소 카드에 달이 붙고, 닉네임을 누르면 프로필이 후기 화면 위에 열린다.
   * 더 보기로 다음 쪽을 받고, 뒤로 가기와 Esc는 프로필만 닫는다. 없는 회원은 짧게 알리고,
   * 프로필의 후기를 누르면 프로필과 후기 화면이 닫히고 그 장소 화면이 열린다.
   */
  async moonProfile(browser, kind) {
    const tonight = tapeTonight()
    const profiles = {
      7: {
        nickname: "은하수 사냥꾼",
        moon: "FULL",
        nights: 31,
        photos: 12,
        reports: [
          { spotId: "listed", spotName: "", nightDate: addDays(tonight, -1), outcome: "CLEAR", text: "주차장 끝이 가장 어두웠어요" },
          { spotId: "listed", spotName: "", nightDate: addDays(tonight, -5), outcome: "PARTLY" },
          { spotId: null, nightDate: addDays(tonight, -9), outcome: "CLOUDED" },
        ],
      },
    }
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      pageSize: 2,
      profiles,
      seed: [
        { nickname: "은하수 사냥꾼", memberId: 7, moon: "FULL", nightDate: addDays(tonight, -1), outcome: "CLEAR" },
        { nickname: "지나가는 사람", memberId: 9, moon: "CRESCENT", nightDate: addDays(tonight, -2), outcome: "CLEAR" },
        { nickname: "탈퇴한 사람", memberId: 10, moon: "HALF", nightDate: addDays(tonight, -3), outcome: "PARTLY" },
      ],
    })
    const { context, page, errors } = await open(browser, kind, { setup: (context) => reports.setup(context) })
    const card = page.locator(".bb .place-view .review-card")
    await card.waitFor({ timeout: 15_000 })
    check((await card.locator(".moon-badge").count()) === 1, "장소의 후기 카드에서 가장 최근 후기의 닉네임 옆에 달이 있다")
    const screen = await openReviews(page)
    const spotName = (await screen.locator(".reviews-title h2").innerText()).trim()
    for (const item of profiles[7].reports) if (item.spotId === "listed") item.spotName = spotName
    const stages = await screen.locator(".review-who .moon-badge").evaluateAll((nodes) => nodes.map((node) => node.dataset.stage))
    check(stages.join(",") === "FULL,CRESCENT,HALF", `후기마다 닉네임 옆에 그 사람의 달이 있다 (${stages.join(",")})`)
    const labels = await screen.locator(".review-who .moon-badge").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("aria-label")))
    check(labels.join("|") === "다녀온 밤 30 이상|다녀온 밤 1~4|다녀온 밤 5~14", `달은 글자 없이 툴팁과 읽는 말로만 몇 밤인지 알려 준다 (${labels.join("|")})`)
    check(!(await screen.locator(".review-who").first().innerText()).includes("밤 30"), "달 옆에 글자 칭호가 보이지 않는다")

    const profile = page.locator(".bb .profile")
    // 프로필 없는 회원
    await screen.getByRole("button", { name: /^탈퇴한 사람/ }).click()
    await profile.waitFor({ timeout: 5_000 })
    await page.waitForFunction(() => /볼 수 없어요/.test(document.querySelector(".bb .profile")?.textContent ?? ""), null, { timeout: 5_000 }).catch(() => {})
    check((await profile.innerText()).includes("이 프로필은 볼 수 없어요"), "프로필이 없으면 짧게 알린다")
    await page.goBack()
    await page.waitForFunction(() => !document.querySelector(".bb .profile"), null, { timeout: 3_000 }).catch(() => {})
    check((await profile.count()) === 0 && (await screen.isVisible()), "뒤로 가기는 프로필만 닫고 후기 화면은 남는다")

    await screen.getByRole("button", { name: /^은하수 사냥꾼/ }).click()
    await profile.waitFor({ timeout: 5_000 })
    await page.waitForFunction(() => document.querySelectorAll(".bb .profile .review").length > 0, null, { timeout: 5_000 }).catch(() => {})
    const head = (await profile.locator(".reviews-head").innerText()).replace(/\s+/g, " ")
    check(head.includes("은하수 사냥꾼") && head.includes("다녀온 밤 31") && head.includes("사진 12장"), `프로필에 닉네임, 다녀온 밤, 사진 수가 있다 (${head})`)
    check((await profile.locator(".reviews-head .moon-badge").getAttribute("aria-label")) === "다녀온 밤 31", "프로필의 달에는 정확한 밤 수가 있다")
    check((await profile.locator(".review").count()) === 2, "후기를 한 쪽만 먼저 보여 준다")
    await profile.getByRole("button", { name: "더 보기" }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .profile .review").length === 3, null, { timeout: 5_000 }).catch(() => {})
    check((await profile.locator(".review").count()) === 3, "더 보기로 다음 쪽이 이어 붙는다")
    check((await profile.getByRole("button", { name: "더 보기" }).count()) === 0, "마지막 쪽이면 더 보기가 없다")
    check(reports.server.profileGets.filter((get) => get.memberId === 7).map((get) => get.page).join(",") === "0,1", "쪽 번호를 올려 받는다")
    await page.keyboard.press("Escape")
    await page.waitForFunction(() => !document.querySelector(".bb .profile"), null, { timeout: 3_000 }).catch(() => {})
    check((await profile.count()) === 0 && (await screen.isVisible()), "Esc는 프로필만 닫는다")

    await screen.getByRole("button", { name: /^은하수 사냥꾼/ }).click()
    const spotButton = profile.locator(".profile-spot").first()
    await spotButton.waitFor({ timeout: 5_000 })
    await spotButton.click()
    await page.waitForFunction(() => !document.querySelector(".bb .profile") && !document.querySelector(".bb .reviews"), null, { timeout: 5_000 }).catch(() => {})
    check((await page.locator(".bb .profile, .bb .reviews").count()) === 0, "프로필의 후기를 누르면 프로필과 후기 화면이 닫힌다")
    check((await placeViewText(page)).includes(spotName), `그 장소 화면이 열려 있다 (${spotName})`)
    check(page.url().startsWith(BASE), "뒤로 가기 칸이 맞게 되돌려져 사이트를 떠나지 않았다")
    // 없는 회원의 프로필은 브라우저가 404를 콘솔에 적는다. 그 한 건만 빼고 본다
    const unexpected = errors.filter((message) => !/status of 404/.test(message))
    check(unexpected.length === 0 && errors.length <= 1, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 프로필의 후기에서 다른 명소의 장소 화면으로 간다. 추천 목록에 있는 명소, 목록에 없어 이번 주를 받아 와야 하는 명소(받는 동안
   * 프로필이 그대로 있고 여는 중이라고 보인다), 보는 밤에 길이 막힌 명소(다른 밤으로 넘기지 않고 알린다), 받는 중에 프로필을
   * 닫은 경우(늦게 온 응답이 화면을 가로채지 않는다)를 본다. 어느 쪽이든 장소 화면에서 뒤로 가면 사이트의 목록에 남는다.
   */
  async profileOpenSpot(browser, kind) {
    const tonight = tapeTonight()
    const responses = JSON.parse(readFileSync("scripts/fixtures/scenarios-api.json", "utf8")).responses
    const baseWeek = JSON.parse(responses["GET /api/v1/recommendations/week?spotId=13&minClearHours=3&preferBefore=02%3A00"].body)
    const weekOf = (spotId, name, edit = (place) => place) => {
      const body = structuredClone(baseWeek)
      const origin = body.data.places[0]
      // 좌표가 목록의 명소와 같으면 장소 화면이 그 명소로 알아본다. 목록 밖 명소답게 떨어뜨려 둔다
      body.data.places = [edit({ ...origin, spotId, id: spotId, name, latitude: origin.latitude + 0.5, longitude: origin.longitude + 0.5 })]
      return body
    }
    const moonBody = responses[Object.keys(responses).find((key) => key.includes("/recommendations/moon?"))].body
    const profiles = {
      8: {
        nickname: "먼 곳 사람",
        moon: "HALF",
        nights: 7,
        photos: 0,
        reports: [
          { spotId: 2, spotName: "평창 육백마지기", nightDate: addDays(tonight, -1), outcome: "CLEAR" },
          { spotId: 8, spotName: "고성 미시령 옛길", nightDate: addDays(tonight, -2), outcome: "CLEAR" },
          { spotId: 99, spotName: "목록 밖 명소", nightDate: addDays(tonight, -3), outcome: "CLEAR" },
          { spotId: 98, spotName: "겨울 통제 명소", nightDate: addDays(tonight, -4), outcome: "PARTLY" },
        ],
      },
    }
    const begin = async (hold) => {
      const reports = fakeReports({ now: tapeNow, origin: BASE, profiles, seed: [{ nickname: "먼 곳 사람", memberId: 8, moon: "HALF", nightDate: addDays(tonight, -1), outcome: "CLEAR" }] })
      const opened = await open(browser, kind, {
        setup: async (context) => {
          await reports.setup(context)
          // 목록 밖 명소를 연 장소 화면이 좌표로 묻는 이번 주와 달빛 달력은 녹화본에 없다. 같은 모양의 응답을 준다
          const cors = { "access-control-allow-origin": BASE }
          await context.route(/\/api\/v1\/recommendations\/week\?lat=/, (route) => {
            if (route.request().method() === "OPTIONS") return route.fallback()
            return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify(baseWeek) })
          })
          await context.route(/\/api\/v1\/recommendations\/moon\?/, (route) => {
            if (route.request().method() === "OPTIONS") return route.fallback()
            return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: moonBody })
          })
          await context.route(/\/api\/v1\/recommendations\/week\?.*spotId=(98|99)/, async (route) => {
            const id = Number(new URL(route.request().url()).searchParams.get("spotId"))
            if (route.request().method() === "OPTIONS") {
              return route.fulfill({ status: 204, headers: { "access-control-allow-origin": BASE, "access-control-allow-headers": "authorization, content-type" } })
            }
            await hold.promise
            const body =
              id === 99
                ? weekOf(99, "목록 밖 명소")
                : weekOf(98, "겨울 통제 명소", (place) => ({
                    ...place,
                    closedFrom: tonight,
                    closedUntil: addDays(tonight, 60),
                    nights: place.nights.filter((night) => night.date < tonight),
                  }))
            return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": BASE }, body: JSON.stringify(body) })
          })
        },
      })
      const screen = await openReviews(opened.page)
      await screen.getByRole("button", { name: /^먼 곳 사람/ }).click()
      const profile = opened.page.locator(".bb .profile")
      await profile.locator(".profile-spot").first().waitFor({ timeout: 5_000 })
      return { ...opened, screen, profile }
    }
    const holder = () => {
      let release
      const promise = new Promise((resolve) => (release = resolve))
      return { promise, release }
    }
    const placeText = async (page) => (await placeViewText(page)).replace(/\s+/g, " ")
    const stays = (page) => page.url().startsWith(BASE) && page.locator(".bb .tonight").count()

    // 목록에 있는 다른 명소
    {
      const hold = holder()
      hold.release()
      const { context, page, profile } = await begin(hold)
      const before = await placeText(page)
      const target = ["평창 육백마지기", "고성 미시령 옛길"].find((name) => !before.includes(name))
      await profile.getByRole("button", { name: new RegExp(target) }).click()
      await page.waitForFunction((name) => document.querySelector(".bb .place-view .sky-text h1")?.textContent?.includes(name), target, { timeout: 5_000 }).catch(() => {})
      check((await page.locator(".bb .profile, .bb .reviews").count()) === 0, "프로필과 후기 화면이 닫힌다")
      check((await placeText(page)).includes(target), `지금 보는 곳과 다른 명소의 장소 화면이 열린다 (${target})`)
      await page.goBack()
      await settle(page, 800)
      check((await placeText(page)) === before && (await stays(page)), "뒤로 가기는 장소 화면을 닫고 처음 보던 곳으로 사이트에 남는다")
      await context.close()
    }
    // 목록에 없는 명소. 받는 동안 프로필이 남고 여는 중이라고 보인다
    {
      const hold = holder()
      const { context, page, profile } = await begin(hold)
      const before = await placeText(page)
      const button = profile.getByRole("button", { name: /목록 밖 명소/ })
      await button.click()
      await settle(page, 300)
      check((await profile.isVisible()) && (await button.innerText()).includes("여는 중"), "받는 동안 프로필이 그대로 있고 여는 중이라고 보인다")
      check(await button.isDisabled(), "받는 동안 같은 후기를 다시 누를 수 없다")
      check((await placeText(page)) === before, "받는 동안 장소 화면은 그대로다")
      hold.release()
      await page.waitForFunction(() => document.querySelector(".bb .place-view")?.textContent?.includes("목록 밖 명소"), null, { timeout: 5_000 }).catch(() => {})
      check((await placeText(page)).includes("목록 밖 명소") && (await page.locator(".bb .profile, .bb .reviews").count()) === 0, "받으면 프로필을 닫고 그 장소 화면을 연다")
      await page.goBack()
      await settle(page, 800)
      check((await placeText(page)) === before && (await stays(page)), "목록 밖 명소에서도 뒤로 가기는 처음 보던 곳으로 사이트에 남는다")
      await context.close()
    }
    // 받는 중에 프로필을 닫으면 늦게 온 응답은 버린다
    {
      const hold = holder()
      const { context, page, screen, profile } = await begin(hold)
      const before = await placeText(page)
      await profile.getByRole("button", { name: /목록 밖 명소/ }).click()
      await settle(page, 200)
      await page.goBack()
      await page.waitForFunction(() => !document.querySelector(".bb .profile"), null, { timeout: 3_000 }).catch(() => {})
      hold.release()
      await settle(page, 600)
      check((await screen.isVisible()) && (await placeText(page)) === before, "받는 중에 프로필을 닫으면 늦게 온 응답이 화면을 바꾸지 못한다")
      await context.close()
    }
    // 보는 밤에 길이 막힌 명소
    {
      const hold = holder()
      hold.release()
      const { context, page, profile } = await begin(hold)
      const before = await placeText(page)
      await profile.getByRole("button", { name: /겨울 통제 명소/ }).click()
      const closure = page.getByRole("dialog", { name: /겨울 통제 명소/ })
      await closure.waitFor({ timeout: 5_000 }).catch(() => {})
      check(await closure.isVisible().catch(() => false), "길이 막힌 밤이면 다른 밤으로 넘기지 않고 경고창을 띄운다")
      check((await placeText(page)) === before && (await profile.isVisible()), "장소 화면은 그대로이고 프로필도 남는다")
      await context.close()
    }
  },

  /**
   * 지난 밤은 날짜 제한 없이 고른다. 미래의 밤은 고를 수 없다. 밤을 고르기 전에 찍은 날짜가 있는 사진을 붙이면
   * 그 사진을 찍은 밤으로 미리 채운다.
   */
  async reportAnyNight(browser, kind) {
    const tonight = tapeTonight()
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const reports = fakeReports({ now: tapeNow, origin: BASE, nickname: "별지기" })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
      },
    })
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    const screen = await openReviews(page)
    await screen.getByRole("button", { name: "후기 남기기" }).click()
    const sheet = page.locator(".bb .sheet")
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 10_000 })
    const dateInput = sheet.getByLabel("다른 날 고르기")
    check((await dateInput.getAttribute("max").catch(() => null)) === tonight, "날짜는 오늘 밤까지만 고를 수 있다")
    const longAgo = addDays(tonight, -30)
    await dateInput.fill(longAgo, { timeout: 3_000 }).catch(() => {})
    check((await sheet.locator(".night-date").getAttribute("data-pressed").catch(() => null)) === "true", "일주일보다 오래된 밤도 고를 수 있다")
    await dateInput.fill(addDays(tonight, 2), { timeout: 3_000 }).catch(() => {})
    await settle(page, 200)
    check((await dateInput.inputValue({ timeout: 3_000 }).catch(() => "")) === longAgo, "미래의 밤은 고를 수 없다")
    await sheet.getByRole("button", { name: "잘 보였어요" }).click()
    await sheet.getByRole("button", { name: "남기기", exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 5_000 }).catch(() => {})
    check(reports.server.puts[0]?.nightDate === longAgo, `고른 날짜의 밤으로 남긴다 ${JSON.stringify(reports.server.puts[0])}`)

    // 찍은 날짜가 있는 사진을 고르면 그 밤으로 옮겨 둔다
    const shotNight = addDays(tonight, -10)
    await screen.getByRole("button", { name: "후기 남기기" }).click()
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 5_000 })
    await sheet.getByLabel("사진이나 영상 고르기").setInputFiles({
      name: "IMG_2001.JPG",
      mimeType: "image/jpeg",
      buffer: photoTakenAt(`${shotNight.replaceAll("-", ":")} 23:10:00`),
    })
    await page.waitForFunction(() => document.querySelector(".bb .sheet .night-date")?.dataset.pressed === "true", null, { timeout: 15_000 }).catch(() => {})
    check((await dateInput.inputValue({ timeout: 3_000 }).catch(() => "")) === shotNight, `사진을 찍은 밤으로 미리 채운다 (${await dateInput.inputValue({ timeout: 1_000 }).catch(() => "")})`)
    check(await sheet.getByText("사진을 찍은 밤이에요").isVisible().catch(() => false), "사진의 날짜로 골랐다는 것이 보인다")
    await sheet.getByRole("button", { name: "잘 보였어요" }).click()
    await sheet.getByRole("button", { name: "남기기", exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 20_000 }).catch(() => {})
    check(
      reports.server.puts[1]?.nightDate === shotNight && reports.server.creates[0]?.nightDate === shotNight,
      `사진을 찍은 밤으로 남기고 사진도 그 밤에 붙인다 ${JSON.stringify(reports.server.puts[1])}`,
    )
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 내 후기가 있는 밤에 찍은 사진을 다른 밤의 시트에 붙이면, 고른 답을 지우지 않도록 밤을 저절로 옮기지 않고 묻는다.
   * 옮긴 밤의 사진과 합쳐 20개를 넘으면 빼라고 하고 남기지 않는다. 한 번에 20개보다 많이 고르면 넘는 것은 담지 않고 알린다.
   */
  async reportShotNight(browser, kind) {
    const tonight = tapeTonight()
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const reports = fakeReports({ now: tapeNow, origin: BASE, nickname: "별지기" })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
      },
    })
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    const screen = await openReviews(page)
    const sheet = page.locator(".bb .sheet")
    const dateInput = sheet.getByLabel("다른 날 고르기")
    const picker = sheet.getByLabel("사진이나 영상 고르기")

    // 열흘 전 밤에 사진 20장과 함께 후기를 남겨 둔다. 22장을 고르면 20장만 담고 두 장은 담지 못했다고 알린다
    const shotNight = addDays(tonight, -10)
    await screen.getByRole("button", { name: "후기 남기기" }).click()
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 10_000 })
    await dateInput.fill(shotNight)
    await sheet.getByRole("button", { name: "잘 보였어요" }).click()
    await picker.setInputFiles(
      Array.from({ length: 22 }, (_, n) => ({ name: `DSC${String(n + 1).padStart(3, "0")}.JPG`, mimeType: "image/jpeg", buffer: STAR_PHOTO })),
    )
    const save = sheet.getByRole("button", { name: "남기기", exact: true })
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet .media-pick img").length >= 20, null, { timeout: 60_000 }).catch(() => {})
    await settle(page, 300)
    check((await sheet.locator(".media-pick li").count()) === 20, `20장만 담는다 (${await sheet.locator(".media-pick li").count()})`)
    const droppedText = (await sheet.locator(".media-dropped").textContent({ timeout: 3_000 }).catch(() => "")) ?? ""
    check(droppedText.includes("20개까지") && droppedText.includes("2개는 담지 못했어요"), `넘게 고른 두 장은 담지 못했다고 알린다 (${droppedText})`)
    check(await sheet.getByRole("button", { name: "사진이나 영상 고르기" }).isDisabled().catch(() => false), "칸이 다 차면 더 고를 수 없다")
    await save.click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 90_000 }).catch(() => {})
    check(reports.server.completes.length === 20, `먼저 남긴 후기에 사진 20장이 붙었다 (${reports.server.completes.length})`)
    const row = screen.locator(".report-media").first()
    const rowFits = await row.evaluate((node) => ({ scrolls: node.scrollWidth > node.clientWidth, thumb: node.firstElementChild?.getBoundingClientRect().width ?? 0 })).catch(() => null)
    check(rowFits !== null && rowFits.scrolls && rowFits.thumb >= 88, `사진이 많은 후기는 작은 사진이 찌그러지지 않고 옆으로 넘어간다 (${JSON.stringify(rowFits)})`)

    // 기본 밤에서 답을 고른 뒤 그 밤에 찍은 사진을 붙인다
    await screen.getByRole("button", { name: "후기 남기기" }).click()
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 5_000 })
    await sheet.getByRole("button", { name: "구름에 가렸어요" }).click()
    await sheet.getByRole("button", { name: "가로등이 켜져 있었어요" }).click()
    await picker.setInputFiles({ name: "IMG_3001.JPG", mimeType: "image/jpeg", buffer: photoTakenAt(`${shotNight.replaceAll("-", ":")} 23:10:00`) })
    const ask = sheet.locator(".shot-night")
    await ask.waitFor({ timeout: 15_000 }).catch(() => {})
    check(await ask.isVisible().catch(() => false), "내 후기가 있는 밤에 찍은 사진이면 옮길지 묻는다")
    check((await dateInput.inputValue({ timeout: 3_000 }).catch(() => "")) !== shotNight, "밤은 저절로 옮기지 않는다")
    check((await sheet.getByRole("button", { name: "구름에 가렸어요" }).getAttribute("aria-pressed")) === "true", "고른 답이 그대로다")
    check((await sheet.getByRole("button", { name: "가로등이 켜져 있었어요" }).getAttribute("aria-pressed")) === "true", "고른 현장 사정도 그대로다")

    await ask.getByRole("button", { name: "그날 밤으로" }).click({ timeout: 3_000 }).catch(() => {})
    check((await dateInput.inputValue({ timeout: 3_000 }).catch(() => "")) === shotNight, "누르면 사진을 찍은 밤으로 옮긴다")
    await page.waitForFunction(() => document.querySelector('.bb .sheet [aria-label="별이 보였나요?"] [aria-pressed="true"]')?.textContent === "잘 보였어요", null, { timeout: 3_000 }).catch(() => {})
    check((await sheet.getByRole("button", { name: "잘 보였어요" }).getAttribute("aria-pressed")) === "true", "옮긴 밤의 내 후기로 채운다")
    check(await sheet.locator(".media-over").isVisible().catch(() => false), "그 밤의 사진과 합쳐 20개를 넘으면 빼라고 한다")
    check(await sheet.getByRole("button", { name: "수정하기" }).isDisabled().catch(() => false), "20개를 넘으면 남길 수 없다")
    check(reports.server.creates.length === 20, "넘는 사진을 올리지 않는다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 후기 화면에서 로그인하면 시트를 남기지 않고 닫아도 내 후기에 고치기와 지우기가 보인다.
   * 서버가 최근 후기를 20개까지만 주므로, 그보다 지난 후기 수를 적고 그 아래에 더 지난 내 후기를 둔다.
   */
  async reviewsLogin(browser, kind) {
    const tonight = tapeTonight()
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL", loggedIn: false })
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      nickname: "별지기",
      seed: Array.from({ length: 21 }, (_, index) => ({ nickname: `나그네${index + 1}`, nightDate: addDays(tonight, -1 - index), outcome: "PARTLY" })),
      own: [{ nightDate: addDays(tonight, -400), outcome: "CLEAR" }],
    })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
      },
    })
    const screen = await openReviews(page)
    const items = screen.locator(".review")
    await page.waitForFunction(() => document.querySelectorAll(".bb .reviews .review").length > 0, null, { timeout: 10_000 }).catch(() => {})
    const gap = screen.locator(".review-gap")
    check((await gap.innerText().catch(() => "")).includes("2개"), `최근 20개 밖의 후기 수를 적는다 (${await gap.innerText().catch(() => "")})`)

    await screen.getByRole("button", { name: "후기 남기기" }).click()
    const sheet = page.locator(".bb .sheet")
    await page.getByLabel("이메일").waitFor({ timeout: 5_000 })
    await page.getByLabel("이메일").fill("star@example.com")
    await page.getByLabel("비밀번호").fill("password1!")
    await sheet.locator("form").getByRole("button", { name: "로그인" }).click()
    await page.waitForFunction(() => document.querySelector(".bb .sheet-head h2")?.textContent?.includes("다녀온 밤"), null, { timeout: 10_000 }).catch(() => {})
    await sheet.getByRole("button", { name: "닫기" }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 5_000 }).catch(() => {})
    const edit = screen.getByRole("button", { name: "수정", exact: true })
    await edit.first().waitFor({ timeout: 5_000 }).catch(() => {})
    check((await edit.count()) === 1, "로그인하면 남기지 않고 닫아도 내 후기에 고치기가 보인다")
    const count = await items.count()
    const last = await items.nth(count - 1).innerText().catch(() => "")
    check(count === 21 && last.includes("별지기"), `더 지난 내 후기는 목록 맨 아래에 있다 (${count})`)
    check((await gap.innerText().catch(() => "")).includes("1개"), "로그인한 뒤에는 내 후기를 빼고 센다")
    const [gapBox, lastBox] = await Promise.all([gap.boundingBox(), items.nth(count - 1).boundingBox()])
    check(gapBox && lastBox && gapBox.y < lastBox.y, "보이지 않는 후기 수는 더 지난 내 후기 위에 있다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 명소의 후기 화면은 그 장소의 후기와 반경 5km 안의 다른 후기를 나눠 보여 준다. 근처 후기에는 남은 곳과 대략의 거리가
   * 붙고, 위치를 공개한 남의 후기에만 '위치 보기'가 있다. 범위를 전국으로 바꾸면 최근에 올라온 순서이고 더 보기로 다음 쪽을
   * 받는다. 위치 보기를 누르면 후기 화면이 닫히고 지도에 그 자리의 표식이 찍히며, 좁은 화면에서는 지도 탭으로 간다.
   */
  async nearbyReviews(browser, kind) {
    const tonight = tapeTonight()
    const filler = Array.from({ length: 21 }, (_, index) => ({
      nickname: `나그네${index + 1}`,
      nightDate: addDays(tonight, -5 - index),
      outcome: "PARTLY",
      areaName: "평창군 대관령면",
      distanceKm: 4,
    }))
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      seed: [{ nickname: "지나가는 사람", nightDate: addDays(tonight, -2), outcome: "CLEAR" }],
      placed: [
        { nickname: "은하수 사냥꾼", nightDate: addDays(tonight, -1), outcome: "CLEAR", spotId: 777, spotTitle: "다른 명소", latitude: 37.65, longitude: 128.7, locationPublic: true, distanceKm: 3 },
        { nickname: "밤산책", nightDate: addDays(tonight, -2), outcome: "CLOUDED", areaName: "강릉시 왕산면", distanceKm: 2 },
        ...filler,
      ],
    })
    const { context, page, errors } = await open(browser, kind, { setup: (context) => reports.setup(context) })
    const screen = await openReviews(page)
    await page.waitForFunction(() => document.querySelectorAll(".bb .reviews .review-sec").length === 2, null, { timeout: 10_000 }).catch(() => {})
    const titles = await screen.locator(".review-sec-title").allInnerTexts()
    check(titles.join("|") === "이 장소|근처 5km", `이 장소의 후기와 근처 후기를 나눠 보여 준다 (${titles.join(", ")})`)
    const [here, near] = [screen.locator(".review-sec").nth(0), screen.locator(".review-sec").nth(1)]
    check((await here.locator(".review").count()) === 1 && (await here.innerText()).includes("지나가는 사람"), "이 장소에는 그 장소의 후기만 있다")
    check(reports.server.nearbyQueries[0]?.spotId !== undefined, `근처 후기는 명소로 묻는다 ${JSON.stringify(reports.server.nearbyQueries[0])}`)
    const privateItem = near.locator(".review", { hasText: "밤산책" })
    check((await privateItem.locator(".review-place").innerText().catch(() => "")) === "강릉시 왕산면 · 약 2km", "위치를 밝히지 않은 후기는 지역 이름과 대략의 거리만 보인다")
    check((await privateItem.getByRole("button", { name: "위치 보기" }).count()) === 0, "위치를 밝히지 않은 후기에는 위치 보기가 없다")
    const publicItem = near.locator(".review", { hasText: "은하수 사냥꾼" })
    check((await publicItem.locator(".review-place").innerText().catch(() => "")) === "다른 명소 · 약 3km", "다른 명소의 후기는 그 명소 이름과 거리가 붙는다")
    check((await near.locator(".review").count()) === 20, "근처 후기는 한 쪽에 20개다")
    await near.getByRole("button", { name: "더 보기" }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .reviews .review-sec:nth-child(2) .review").length === 23, null, { timeout: 5_000 }).catch(() => {})
    check((await near.locator(".review").count()) === 23 && (await near.getByRole("button", { name: "더 보기" }).count()) === 0, "더 보기로 다음 쪽을 이어 붙인다")

    await screen.getByRole("button", { name: "전국", exact: true }).click()
    await page.waitForFunction(() => document.querySelector(".bb .reviews-title h2")?.textContent === "전국 후기", null, { timeout: 5_000 }).catch(() => {})
    await page.waitForFunction(() => document.querySelectorAll(".bb .reviews .review").length > 0, null, { timeout: 5_000 }).catch(() => {})
    const firstAll = await screen.locator(".review").first().innerText().catch(() => "")
    check((await screen.locator(".review-sec").count()) === 0 && firstAll.includes("은하수 사냥꾼"), `전국은 나누지 않고 최근에 올라온 것부터다 (${firstAll.replace(/\s+/g, " ")})`)
    check((await screen.locator(".review").count()) === 20, "전국도 한 쪽에 20개다")
    await screen.getByRole("button", { name: "더 보기" }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .reviews .review").length === 23, null, { timeout: 5_000 }).catch(() => {})
    check((await screen.locator(".review").count()) === 23, "전국도 더 보기로 다음 쪽을 받는다")
    await screen.getByRole("button", { name: "이 근처" }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .reviews .review-sec").length === 2, null, { timeout: 5_000 }).catch(() => {})

    await screen.locator(".review", { hasText: "은하수 사냥꾼" }).getByRole("button", { name: "위치 보기" }).click()
    await page.waitForFunction(() => !document.querySelector(".bb .reviews"), null, { timeout: 5_000 }).catch(() => {})
    check((await page.locator(".bb .reviews").count()) === 0, "위치 보기를 누르면 후기 화면이 닫힌다")
    if (kind === "mobile") {
      await page.waitForFunction(() => document.querySelector('.bb .nav [aria-selected="true"]')?.textContent?.includes("지도"), null, { timeout: 5_000 }).catch(() => {})
      check((await page.getByRole("tab", { name: "지도" }).getAttribute("aria-selected")) === "true", "좁은 화면에서는 지도 탭으로 간다")
    }
    const mark = page.locator(".bb .report-mark")
    await mark.waitFor({ timeout: 30_000 }).catch(() => {})
    await settle(page, 2500)
    const [markBox, mapBox] = await Promise.all([mark.boundingBox(), page.locator(".bb .maplibregl-canvas:visible").first().boundingBox()])
    const centered =
      markBox && mapBox && Math.abs(markBox.x + markBox.width / 2 - (mapBox.x + mapBox.width / 2)) < 40 && Math.abs(markBox.y + markBox.height - (mapBox.y + mapBox.height / 2)) < 40
    check(Boolean(centered), `지도가 그 자리로 옮겨 표식을 찍는다 (${JSON.stringify(markBox)} / ${JSON.stringify(mapBox)})`)
    const viewport = page.viewportSize()
    check(Boolean(markBox && markBox.y > 0 && markBox.y + markBox.height < viewport.height), `표식이 화면 안에 보인다 (${JSON.stringify(markBox)})`)
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 지도에서 고른 자리의 카드에 근처 후기 수가 붙고, 누르면 그 자리의 후기 화면이 열린다. 거기서 좌표 후기를 남긴다.
   * 정확한 위치 공개는 기본으로 꺼져 있다. 고치기에서는 밤을 바꿀 수 없고 공개 여부를 바꾼다. 위치가 든 사진을 붙이면
   * 사진을 찍은 자리로 옮길지 묻고, 옮기면 그 좌표로 고친다. 가려진 사진이 붙은 후기는 공개를 켤 수 없다.
   * 하루 개수를 넘으면 그 까닭을 알린다.
   */
  async pointReport(browser, kind) {
    const tonight = tapeTonight()
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      nickname: "별지기",
      dailyLimit: 1,
      placed: [{ nickname: "밤산책", nightDate: addDays(tonight, -3), outcome: "CLEAR", areaName: "강릉시 성산면", distanceKm: 2 }],
    })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
        await fakePickApis(context)
      },
    })
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    await pickOnMap(page, context, kind)
    const row = page.locator(".bb .pickcard").getByRole("button", { name: /근처 후기|첫 후기/ })
    await row.filter({ hasText: "1개" }).waitFor({ timeout: 10_000 }).catch(() => {})
    check((await row.innerText().catch(() => "")).includes("근처 후기 1개"), `고른 자리의 카드에 근처 후기 수가 붙는다 (${await row.innerText().catch(() => "")})`)
    await row.click()
    const screen = page.locator(".bb .reviews")
    await screen.locator(".review").first().waitFor({ timeout: 10_000 }).catch(() => {})
    check((await screen.locator(".reviews-title h2").innerText().catch(() => "")) === "강릉시 왕산면 근처", "그 자리의 후기 화면이 열린다")
    check((await screen.locator(".review-sec").count()) === 0 && (await screen.locator(".review").count()) === 1, "명소가 아닌 자리는 근처 후기만 있다")
    check(reports.server.nearbyQueries.some((query) => query.lat && !query.spotId), "근처 후기는 좌표로 묻는다")

    await screen.getByRole("button", { name: "후기 남기기" }).click()
    const sheet = page.locator(".bb .sheet")
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 10_000 })
    const publicSwitch = sheet.getByRole("switch", { name: "정확한 위치 공개" })
    check((await publicSwitch.count()) === 1 && !(await publicSwitch.isChecked()), "정확한 위치 공개는 기본으로 꺼져 있다")
    await sheet.getByRole("button", { name: "어젯밤" }).click()
    await sheet.getByRole("button", { name: "잘 보였어요" }).click()
    await sheet.getByRole("button", { name: "남기기", exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 10_000 }).catch(() => {})
    const post = reports.server.posts[0]
    check(
      post?.nightDate === addDays(tonight, -1) && post?.locationPublic === false && typeof post?.latitude === "number" && post?.outcome === "CLEAR",
      `고른 자리에 위치를 밝히지 않은 좌표 후기로 남긴다 ${JSON.stringify(post)}`,
    )
    const mineItem = screen.locator(".review", { hasText: "별지기" })
    await mineItem.waitFor({ timeout: 5_000 }).catch(() => {})
    check((await mineItem.locator(".review-place").innerText().catch(() => "")).startsWith("강릉시 왕산면"), "남긴 후기가 그 자리의 후기 화면에 지역 이름과 함께 보인다")

    // 같은 자리에서 같은 밤으로 다시 남기려 하면, 서버가 고쳐 쓸 그 후기로 채우고 그렇다고 적는다
    await screen.getByRole("button", { name: "후기 남기기" }).click()
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 5_000 })
    await sheet.getByRole("button", { name: "어젯밤" }).click()
    const mergeNote = sheet.getByText("이날 밤에 1km 안에 남긴 후기가 있어서 그 후기를 고쳐요")
    await mergeNote.waitFor({ timeout: 5_000 }).catch(() => {})
    check(await mergeNote.isVisible().catch(() => false), "같은 밤 1km 안에 남긴 내 후기가 있으면 고쳐 쓴다고 적는다")
    // 고쳐 쓸 후기로 채우는 것은 찾은 다음 그림에서다
    await sheet.locator('button[aria-pressed="true"]', { hasText: "잘 보였어요" }).waitFor({ timeout: 3_000 }).catch(() => {})
    check((await sheet.getByRole("button", { name: "잘 보였어요" }).getAttribute("aria-pressed")) === "true", "고쳐 쓸 후기의 고른 것으로 채운다")
    check((await sheet.getByRole("button", { name: "수정하기" }).count()) === 1, "남기기 대신 수정하기다")
    await sheet.getByRole("button", { name: "오늘 밤" }).click()
    check(!(await mergeNote.isVisible().catch(() => false)), "그 밤에 남긴 후기가 없으면 적지 않는다")
    check(reports.server.nearbyQueries.some((query) => query.radiusKm === "3"), "새 좌표 후기를 열면 둘레의 내 후기를 찾는다")
    await page.goBack()
    await settle(page, 600)

    // 고치기: 밤은 잠겨 있고, 위치가 든 사진을 붙이면 그 자리로 옮길지 묻는다
    await mineItem.getByRole("button", { name: "수정", exact: true }).click()
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 5_000 })
    check(await sheet.getByRole("button", { name: "어젯밤" }).isDisabled(), "좌표 후기를 고칠 때는 밤을 바꿀 수 없다")
    check((await sheet.getByRole("button", { name: "잘 보였어요" }).getAttribute("aria-pressed")) === "true", "고치기로 열면 고른 것이 그대로다")
    await publicSwitch.check()
    await sheet.getByLabel("사진이나 영상 고르기").setInputFiles({ name: "DSC01234.JPG", mimeType: "image/jpeg", buffer: STAR_PHOTO })
    const ask = sheet.locator(".photo-place")
    await ask.getByRole("button", { name: "그곳으로 옮기기" }).waitFor({ timeout: 15_000 }).catch(() => {})
    check((await ask.innerText().catch(() => "")).includes("사진을 찍은 곳이"), `위치가 든 사진을 붙이면 그 자리로 옮길지 묻는다 (${await ask.innerText().catch(() => "")})`)
    await ask.getByRole("button", { name: "그곳으로 옮기기" }).click({ timeout: 3_000 })
    await sheet.getByRole("button", { name: "수정하기" }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 20_000 }).catch(() => {})
    const update = reports.server.updates[0]
    check(
      update?.locationPublic === true && Math.abs((update?.latitude ?? 0) - 37.6167) < 0.001 && Math.abs((update?.longitude ?? 0) - 128.7333) < 0.001,
      `공개로 바꾸고 사진을 찍은 자리로 옮겨 고친다 ${JSON.stringify(update)}`,
    )
    const created = reports.server.creates[0]
    check(typeof created?.reportId === "number", `좌표 후기의 사진은 후기 ID로 붙인다 ${JSON.stringify(created && { reportId: created.reportId })}`)
    check(created && !/latitude|location|GPS/i.test(JSON.stringify(created)), "사진의 위치는 업로드 요청에 싣지 않는다")

    // 신고로 사진이 가려진 후기는 위치를 공개할 수 없다
    const own = reports.server.reports.find((item) => item.spotId === null)
    if (own) {
      own.media.forEach((media) => (media.hidden = true))
      own.locationPublic = false
    }
    await screen.getByRole("button", { name: "전국", exact: true }).click()
    await screen.getByRole("button", { name: "이 근처" }).click()
    await mineItem.getByRole("button", { name: "수정", exact: true }).waitFor({ timeout: 5_000 }).catch(() => {})
    await mineItem.getByRole("button", { name: "수정", exact: true }).click()
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 5_000 })
    check(await publicSwitch.isDisabled().catch(() => false), "가려진 사진이 붙은 후기는 위치 공개를 켤 수 없다")
    check((await sheet.innerText()).includes("가려진 사진이 있어 위치를 공개할 수 없어요"), "왜 켤 수 없는지 적는다")
    await page.goBack()
    await settle(page, 600)

    // 지우기
    await mineItem.getByRole("button", { name: "삭제", exact: true }).click()
    await mineItem.getByRole("button", { name: "삭제", exact: true }).click()
    await page.waitForFunction(() => !document.querySelector(".bb .reviews .review [data-mine]"), null, { timeout: 5_000 }).catch(() => {})
    check(reports.server.removals.length === 1, "내 좌표 후기는 후기 ID로 지운다")

    // 하루 개수를 넘으면 그 까닭을 알린다
    await screen.getByRole("button", { name: "후기 남기기" }).click()
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 5_000 })
    await sheet.getByRole("button", { name: "오늘 밤" }).click()
    await sheet.getByRole("button", { name: "구름에 가렸어요" }).click()
    await sheet.getByRole("button", { name: "남기기", exact: true }).click()
    const limit = page.getByText("좌표 후기는 하루 10개까지 남길 수 있어요.").first()
    await limit.waitFor({ timeout: 5_000 }).catch(() => {})
    check(await limit.isVisible().catch(() => false), "하루 개수를 넘으면 그 까닭을 알린다")
    const unexpected = errors.filter((message) => !/status of 429/.test(message))
    check(unexpected.length === 0, `콘솔 오류가 없다 ${unexpected.join(" / ")}`)
    await context.close()
  },

  /**
   * 새 좌표 후기에 위치가 든 사진을 붙여 그 자리로 옮기면, 사진을 찍은 자리에 바로 남긴다. 사진의 위치는 업로드에 싣지 않는다.
   * 한국 밖이라 서버가 400으로 답하면 그 까닭을 알린다.
   */
  async pointReportMove(browser, kind) {
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const reports = fakeReports({ now: tapeNow, origin: BASE, nickname: "별지기" })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
        await fakePickApis(context)
      },
    })
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    await pickOnMap(page, context, kind)
    await page.locator(".bb .pickcard").getByRole("button", { name: /근처 후기|첫 후기/ }).click()
    const screen = page.locator(".bb .reviews")
    await screen.getByRole("button", { name: "후기 남기기" }).click()
    const sheet = page.locator(".bb .sheet")
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 10_000 })
    await sheet.getByRole("button", { name: "어젯밤" }).click()
    await sheet.getByRole("button", { name: "잘 보였어요" }).click()
    await sheet.getByLabel("사진이나 영상 고르기").setInputFiles({ name: "DSC01234.JPG", mimeType: "image/jpeg", buffer: STAR_PHOTO })
    const ask = sheet.locator(".photo-place")
    const move = ask.getByRole("button", { name: "그곳으로 옮기기" })
    await move.waitFor({ timeout: 15_000 }).catch(() => {})
    check(await move.isVisible().catch(() => false), "새 좌표 후기에도 위치가 든 사진을 붙이면 그 자리로 옮길지 묻는다")
    await move.click({ timeout: 3_000 })
    check((await ask.innerText().catch(() => "")).includes("사진을 찍은 곳에 남겨요"), "옮기면 사진을 찍은 자리로 남긴다고 적는다")
    await sheet.getByRole("button", { name: "남기기", exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 20_000 }).catch(() => {})
    const post = reports.server.posts[0]
    check(
      reports.server.posts.length === 1 && Math.abs((post?.latitude ?? 0) - 37.6167) < 0.001 && Math.abs((post?.longitude ?? 0) - 128.7333) < 0.001,
      `사진을 찍은 자리에 바로 남긴다 ${JSON.stringify(post)}`,
    )
    check(reports.server.updates.length === 0, "남긴 뒤에 다시 옮기지 않는다")
    const created = reports.server.creates[0]
    check(
      typeof created?.reportId === "number" && !/latitude|location|GPS/i.test(JSON.stringify(created)),
      `사진의 위치는 업로드 요청에 싣지 않는다 ${JSON.stringify(created)}`,
    )

    // 한국 밖의 자리면 서버가 400으로 답한다
    await context.route(/\/api\/v1\/reports$/, (route) => {
      if (route.request().method() !== "POST") return route.fallback()
      return route.fulfill({
        status: 400,
        contentType: "application/json",
        headers: { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" },
        body: JSON.stringify({ success: false, status: 400, message: "지금은 한국 안의 위치만 볼 수 있습니다." }),
      })
    })
    await screen.getByRole("button", { name: "후기 남기기" }).click()
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 5_000 })
    await sheet.getByRole("button", { name: "오늘 밤" }).click()
    await sheet.getByRole("button", { name: "구름에 가렸어요" }).click()
    await sheet.getByRole("button", { name: "남기기", exact: true }).click()
    const outside = page.getByText("한국 안에서만 후기를 남길 수 있어요.").first()
    await outside.waitFor({ timeout: 5_000 }).catch(() => {})
    check(await outside.isVisible().catch(() => false), "한국 밖이라 남기지 못하면 그 까닭을 알린다")
    const unexpected = errors.filter((message) => !/status of 400/.test(message))
    check(unexpected.length === 0, `콘솔 오류가 없다 ${unexpected.join(" / ")}`)
    await context.close()
  },

  /**
   * 갤럭시 DNG를 그대로 고른다. 브라우저는 RAW를 풀지 못하므로 안에 든 미리보기 JPEG를 꺼내 RAW의 방향대로 세워 올린다.
   * 촬영 정보, 찍은 밤, 촬영 위치는 미리보기가 아니라 원본 RAW의 EXIF에서 읽는다. 올라간 JPEG에는 위치 정보가 없다.
   * 미리보기가 없는 RAW는 짧게 올릴 수 없다고만 알린다.
   */
  async reportRawPhoto(browser, kind) {
    const tonight = tapeTonight()
    const shotNight = addDays(tonight, -3)
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const reports = fakeReports({ now: tapeNow, origin: BASE, nickname: "별지기" })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
        await fakePickApis(context)
      },
    })
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    await pickOnMap(page, context, kind)
    await page.locator(".bb .pickcard").getByRole("button", { name: /근처 후기|첫 후기/ }).click()
    const screen = page.locator(".bb .reviews")
    await screen.getByRole("button", { name: "후기 남기기" }).click()
    const sheet = page.locator(".bb .sheet")
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 10_000 })
    const picker = sheet.getByLabel("사진이나 영상 고르기")
    const accept = (await picker.getAttribute("accept").catch(() => "")) ?? ""
    check(accept.includes(".dng") && accept.includes("image/x-adobe-dng"), `파일 고르기가 DNG를 받는다 (${accept})`)
    const taken = (time) => `${shotNight.replaceAll("-", ":")} ${time}`
    await picker.setInputFiles([
      { name: "20261127_231000.dng", mimeType: "image/x-adobe-dng", buffer: galaxyDng({ taken: taken("23:10:00") }) },
      { name: "20261127_231500.dng", mimeType: "image/x-adobe-dng", buffer: galaxyDng({ taken: taken("23:15:00"), broken: true }) },
    ])
    await page
      .waitForFunction(() => document.querySelectorAll('.bb .sheet .media-pick li[data-status="preparing"]').length === 0, null, { timeout: 20_000 })
      .catch(() => {})
    const shot = await sheet.locator(".media-shot").first().innerText({ timeout: 3_000 }).catch(() => "")
    check(
      shot.includes("Galaxy S23 Ultra") && shot.includes("6.3mm") && shot.includes("f/1.8") && shot.includes("1/8초") && shot.includes("ISO 800"),
      `DNG의 촬영 정보를 원본 RAW에서 읽어 보여 준다 (${shot})`,
    )
    const badItem = sheet.locator('.media-pick li[data-status="problem"]')
    const bad = await badItem.first().innerText({ timeout: 3_000 }).catch(() => "")
    check((await badItem.count()) === 1 && bad.includes("이 파일은 올릴 수 없어요."), `미리보기가 없는 RAW는 올릴 수 없다고만 알린다 (${bad})`)
    await badItem.getByRole("button", { name: "빼기" }).click({ timeout: 3_000 }).catch(() => {})
    await page.waitForFunction(() => document.querySelector(".bb .sheet .night-date")?.dataset.pressed === "true", null, { timeout: 5_000 }).catch(() => {})
    check((await sheet.getByLabel("다른 날 고르기").inputValue({ timeout: 3_000 }).catch(() => "")) === shotNight, "DNG를 찍은 밤으로 미리 채운다")
    const move = sheet.locator(".photo-place").getByRole("button", { name: "그곳으로 옮기기" })
    await move.waitFor({ timeout: 10_000 }).catch(() => {})
    check(await move.isVisible().catch(() => false), "DNG의 촬영 위치로 옮길지 묻는다")
    await move.click({ timeout: 3_000 }).catch(() => {})
    await sheet.getByRole("button", { name: "잘 보였어요" }).click()
    await sheet.getByRole("button", { name: "남기기", exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 20_000 }).catch(() => {})
    const post = reports.server.posts[0]
    check(
      Math.abs((post?.latitude ?? 0) - 37.7) < 0.001 && Math.abs((post?.longitude ?? 0) - 128.6) < 0.001 && post?.nightDate === shotNight,
      `미리보기 속 위치가 아니라 원본 RAW의 위치와 밤으로 남긴다 ${JSON.stringify(post)}`,
    )
    const create = reports.server.creates[0]
    check(
      reports.server.creates.length === 1 && create?.kind === "PHOTO" && create?.contentType === "image/jpeg" && create?.width === 1365 && create?.height === 2048,
      `미리보기를 RAW의 방향대로 세워 긴 변 2048px JPEG로 올린다 ${JSON.stringify(create && { ...create, shot: undefined })}`,
    )
    check(create?.shot?.camera === "samsung Galaxy S23 Ultra" && create?.shot?.iso === 800, `촬영 정보는 RAW의 것을 남긴다 ${JSON.stringify(create?.shot)}`)
    check(create && !/latitude|location|GPS/i.test(JSON.stringify(create)), "사진의 위치는 업로드 요청에 싣지 않는다")
    const stored = [...reports.server.objects.entries()]
    const main = stored.find(([key]) => /\d+\.jpg$/.test(key))?.[1]
    const thumb = stored.find(([key]) => key.endsWith("-s.jpg"))?.[1]
    const mainSize = main ? jpegSize(main.body) : null
    const thumbSize = thumb ? jpegSize(thumb.body) : null
    check(mainSize?.width === 1365 && mainSize?.height === 2048, `올라간 사진이 세로로 선 1365x2048이다 ${JSON.stringify(mainSize)}`)
    check(main && !hasExif(main.body), "올라간 JPEG에는 위치 정보를 포함한 EXIF가 없다")
    check(main && main.body[0] === 0xff && main.body[1] === 0xd8 && !main.body.includes(Buffer.from("II*\0", "latin1")), "원본 RAW가 아니라 다시 저장한 JPEG를 올린다")
    check(thumbSize?.width === 320 && thumbSize?.height === 480, `작은 사진도 세워서 긴 변 480px이다 ${JSON.stringify(thumbSize)}`)
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 로그인하지 않고 고른 자리의 후기 화면에서 '후기 남기기'를 누르면 로그인 창이 먼저 뜨고, 로그인하면 그 자리의 후기 시트가
   * 이어서 열린다. 소셜로 처음 가입하면 돌아와서 닉네임을 정한 뒤에 열린다.
   */
  async pointReportLogin(browser, kind) {
    for (const way of ["email", "social"]) {
      const members =
        way === "email"
          ? fakeMembers({ nickname: "별지기", provider: "LOCAL", loggedIn: false })
          : fakeMembers({ nickname: "별지기4821", loggedIn: false, socialSignup: true })
      const reports = fakeReports({ now: tapeNow, origin: BASE, nickname: way === "email" ? "별지기" : "별지기4821" })
      const { context, page, errors } = await open(browser, kind, {
        setup: async (context) => {
          await members.setup(context)
          await reports.setup(context)
          await fakePickApis(context)
        },
      })
      await pickOnMap(page, context, kind)
      await page.locator(".bb .pickcard").getByRole("button", { name: /근처 후기|첫 후기/ }).click()
      await page.locator(".bb .reviews").getByRole("button", { name: "후기 남기기" }).click()
      const sheet = page.locator(".bb .sheet")
      if (way === "email") {
        await page.getByLabel("이메일").waitFor({ timeout: 5_000 })
        await page.getByLabel("이메일").fill("star@example.com")
        await page.getByLabel("비밀번호").fill("password1!")
        await sheet.locator("form").getByRole("button", { name: "로그인" }).click()
      } else {
        await sheet.locator('[data-provider="kakao"]').click()
        const input = page.locator(".bb .sheet #nickname")
        await input.waitFor({ timeout: 90_000 })
        check((await input.inputValue()) === "별지기4821", "소셜로 처음 가입했으면 닉네임 시트가 먼저 뜬다")
        await sheet.getByRole("button", { name: "이대로 시작" }).click()
      }
      const publicSwitch = sheet.getByRole("switch", { name: "정확한 위치 공개" })
      await publicSwitch.waitFor({ state: "attached", timeout: 10_000 }).catch(() => {})
      check((await publicSwitch.count()) === 1, `${way === "email" ? "이메일로 로그인하면" : "닉네임을 정하면"} 고른 자리의 후기 시트가 이어서 열린다`)
      check((await sheet.locator(".sheet-head h2").innerText().catch(() => "")).startsWith("강릉시 왕산면"), "고른 자리의 이름으로 연다")
      check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
      await context.close()
    }
  },

  /**
   * 지도의 후기 레이어. 후기가 있는 곳에 카메라 표식을 두고, 멀리서는 가까운 것끼리 수로 묶는다. 위치를 밝히지 않은 후기의
   * 지역 묶음은 점선이다. 표식을 누르면 그 근처의 후기 화면이 열린다.
   */
  async reviewLayer(browser, kind) {
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      reportMap: {
        points: [
          { spotId: 501, spotTitle: "안반데기", latitude: 37.6263, longitude: 128.7394, count: 3 },
          { spotId: null, spotTitle: null, latitude: 37.645, longitude: 128.75, count: 1 },
        ],
        areas: [
          { areaName: "강릉시 성산면", latitude: 37.7, longitude: 128.8, count: 2 },
          { areaName: "제주시 애월읍", latitude: 33.46, longitude: 126.33, count: 1 },
        ],
      },
    })
    const { context, page, errors } = await open(browser, kind, { setup: (context) => reports.setup(context) })
    if (kind === "mobile") await page.getByRole("tab", { name: "지도" }).click()
    await page.waitForSelector(".bb .pin", { timeout: 60_000 })
    await page.getByRole("button", { name: "후기", exact: true }).click()
    const pins = page.locator(".bb .rpin:visible")
    await pins.first().waitFor({ timeout: 15_000 }).catch(() => {})
    await settle(page, 1500)
    const labels = await pins.evaluateAll((nodes) => nodes.map((node) => `${node.dataset.group}/${node.dataset.approx}/${node.textContent}`))
    check(labels.includes("1/0/6"), `멀리서는 가까운 후기를 수로 묶는다 (${labels.join(", ")})`)
    check(labels.includes("0/1/"), `위치를 밝히지 않은 지역 묶음은 따로 점선으로 그린다 (${labels.join(", ")})`)
    const legend = await page.locator(".bb .map-card.bl:visible, .bb .map-legend:visible").first().innerText().catch(() => "")
    check(legend.includes("점선은 위치를 밝히지 않은 후기예요"), `점선의 뜻만 적는다 (${legend})`)

    await pins.filter({ hasText: "6" }).first().click()
    const screen = page.locator(".bb .reviews")
    await screen.waitFor({ timeout: 5_000 }).catch(() => {})
    check((await screen.locator(".reviews-title h2").innerText().catch(() => "")) === "안반데기 근처", "묶음을 누르면 그 근처의 후기 화면이 열린다")
    const query = reports.server.nearbyQueries.at(-1)
    check(query?.lat && Number(query?.radiusKm) > 5 && Number(query?.radiusKm) <= 30, `묶음이 다 들어오는 반경으로 묻는다 ${JSON.stringify(query)}`)
    await page.goBack()
    await settle(page, 600)
    check((await page.locator(".bb .reviews").count()) === 0, "후기 화면은 뒤로 가기로 닫힌다")
    await pins.filter({ hasNotText: "6" }).first().click()
    await screen.waitFor({ timeout: 5_000 }).catch(() => {})
    check((await screen.locator(".reviews-title h2").innerText().catch(() => "")) === "제주시 애월읍 근처", "지역 묶음을 누르면 그 지역 근처의 후기 화면이 열린다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 후기 시트의 장비 칩. '+ 새 장비'는 시트 위의 패널로 열리고 사진의 기종과 렌즈로 채워 둔다. 저장하면 칩이 생기며 바로
   * 골라지고, 고른 칩의 연필로 같은 패널에서 고친다. 고른 칩을 다시 누르면 고르지 않는다. 사진은 고른 장비로 붙는다
   */
  async reportGear(browser, kind) {
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const reports = fakeReports({ now: tapeNow, origin: BASE, nickname: "별지기" })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
      },
    })
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    const sheet = await openReportWithPhoto(page, { name: "DSC01234.JPG", mimeType: "image/jpeg", buffer: STAR_PHOTO })
    await sheet.getByRole("button", { name: "+ 새 장비" }).click({ timeout: 3_000 }).catch(() => {})
    const panel = page.locator(".bb .gear-panel")
    await panel.waitFor({ timeout: 3_000 }).catch(() => {})
    check((await panel.getAttribute("aria-label").catch(() => null)) === "새 장비", "'+ 새 장비'는 시트 위의 패널로 열린다")
    const name = panel.getByLabel("이름")
    check(
      (await name.inputValue({ timeout: 3_000 }).catch(() => "")) === "SONY ILCE-7M4 + FE 14mm F1.8 GM" &&
        (await panel.getByLabel("본체").inputValue().catch(() => "")) === "SONY ILCE-7M4" &&
        (await panel.getByLabel("렌즈").inputValue().catch(() => "")) === "FE 14mm F1.8 GM",
      "새 장비는 사진의 기종과 렌즈로 채워 둔다",
    )
    check(await saveVisible(panel), "패널의 저장 버튼이 화면 안에 보인다")
    await name.fill("A7M4 별 사진", { timeout: 3_000 }).catch(() => {})
    await panel.getByRole("button", { name: "저장", exact: true }).click({ timeout: 3_000 }).catch(() => {})
    await panel.waitFor({ state: "detached", timeout: 5_000 }).catch(() => {})
    const created = reports.server.gears[0]
    check(created?.name === "A7M4 별 사진" && created?.body === "SONY ILCE-7M4", `패널에서 장비를 만든다 ${JSON.stringify(created)}`)
    check((await pressedGear(sheet)) === "A7M4 별 사진", "만든 장비가 칩 줄에 생기고 바로 골라진다")
    check((await sheetCount(page)) === 1 && (await sheet.locator(".media-pick li").count()) === 1, "패널을 닫아도 후기 시트와 고른 사진은 그대로다")

    await sheet.getByRole("button", { name: "A7M4 별 사진 수정" }).click({ timeout: 3_000 }).catch(() => {})
    await panel.waitFor({ timeout: 3_000 }).catch(() => {})
    check((await panel.getAttribute("aria-label").catch(() => null)) === "장비 수정", "고른 칩의 연필은 같은 패널로 고친다")
    check((await panel.getByLabel("이름").inputValue().catch(() => "")) === "A7M4 별 사진", "고칠 때는 그 장비의 값으로 채운다")
    await panel.getByLabel("그 밖의 장비").fill("삼각대", { timeout: 3_000 }).catch(() => {})
    await panel.getByRole("button", { name: "저장", exact: true }).click({ timeout: 3_000 }).catch(() => {})
    await panel.waitFor({ state: "detached", timeout: 5_000 }).catch(() => {})
    check(reports.server.gears.length === 1 && reports.server.gears[0].extras === "삼각대", "고른 장비를 그 자리에서 고친다")
    check((await pressedGear(sheet)) === "A7M4 별 사진", "고친 뒤에도 그 장비가 골라져 있다")

    await sheet.getByRole("button", { name: "A7M4 별 사진", exact: true }).click({ timeout: 3_000 }).catch(() => {})
    check(
      (await pressedGear(sheet)) === null && (await sheet.getByRole("button", { name: "A7M4 별 사진 수정" }).count()) === 0,
      "고른 칩을 다시 누르면 고르지 않는다",
    )
    await sheet.getByRole("button", { name: "A7M4 별 사진", exact: true }).click({ timeout: 3_000 }).catch(() => {})
    check((await pressedGear(sheet)) === "A7M4 별 사진", "칩을 한 번 누르면 고른다")
    await sheet.getByRole("button", { name: "남기기", exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 20_000 }).catch(() => {})
    check(created && reports.server.creates[0]?.gearSetId === created.gearSetId, "고른 장비로 사진을 붙인다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 장비 패널은 뒤로 가기, Esc, 바깥 누르기, 닫기 버튼으로 패널만 닫힌다. 후기 시트와 고른 사진, 답은 그대로 남는다.
   * 전에는 장비를 적다가 Esc나 뒤로 가기를 누르면 후기 시트까지 닫혀 붙인 사진을 잃었다
   */
  async gearPanelBack(browser, kind) {
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const reports = fakeReports({ now: tapeNow, origin: BASE, nickname: "별지기" })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
      },
    })
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    const sheet = await openReportWithPhoto(page, { name: "DSC01234.JPG", mimeType: "image/jpeg", buffer: STAR_PHOTO })
    const panel = page.locator(".bb .gear-panel")
    const intact = async () =>
      (await sheetCount(page)) === 1 &&
      (await sheet.locator(".media-pick li").count()) === 1 &&
      (await sheet.getByRole("button", { name: "잘 보였어요" }).getAttribute("aria-pressed").catch(() => null)) === "true"
    const openPanel = async () => {
      await sheet.getByRole("button", { name: "+ 새 장비" }).click({ timeout: 3_000 }).catch(() => {})
      await panel.waitFor({ timeout: 3_000 }).catch(() => {})
    }

    await openPanel()
    const opened = (await panel.count()) === 1
    await page.goBack()
    await settle(page, 600)
    check(opened && (await panel.count()) === 0 && (await intact()), "뒤로 가기는 패널만 닫고 후기 시트와 고른 사진은 남긴다")
    await openPanel()
    await page.keyboard.press("Escape")
    await settle(page, 300)
    check(opened && (await panel.count()) === 0 && (await intact()), "Esc도 패널만 닫는다")
    await openPanel()
    await page.mouse.click(5, (page.viewportSize()?.height ?? 800) - 5)
    await settle(page, 300)
    check(opened && (await panel.count()) === 0 && (await intact()), "패널 바깥을 누르면 패널만 닫힌다")
    await openPanel()
    await panel.getByRole("button", { name: "닫기" }).click({ timeout: 3_000 }).catch(() => {})
    await settle(page, 600)
    check(opened && (await panel.count()) === 0 && (await intact()), "패널의 닫기 버튼도 패널만 닫는다")
    check(reports.server.gears.length === 0, "닫으면 장비를 만들지 않는다")
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0 && page.url().startsWith(BASE), "패널을 닫은 뒤의 뒤로 가기는 후기 시트를 닫는다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 지금 폰의 장비가 있는 사람이 이전 갤럭시로 찍은 사진을 붙인다. 맞는 장비가 없으니 아무것도 고르지 않고 그 폰 이름으로
   * 저장하자고 한 줄 제안한다. '+ 새 장비'는 그 폰 이름으로 채운다. 휴대폰 키보드가 올라와 화면이 줄어도 저장 버튼이 보인다
   */
  async gearOldPhone(browser, kind) {
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const reports = fakeReports({ now: tapeNow, origin: BASE, nickname: "별지기" })
    reports.server.gears.push({ gearSetId: 50, name: "S24 Ultra", body: "Galaxy S24 Ultra", lens: null, extras: null })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
      },
    })
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    const dng = galaxyDng({ taken: "2026:11:20 23:10:00" })
    const sheet = await openReportWithPhoto(page, { name: "20231120_231000.dng", mimeType: "image/x-adobe-dng", buffer: dng })
    await sheet.getByRole("button", { name: "S24 Ultra", exact: true }).waitFor({ timeout: 5_000 }).catch(() => {})
    check((await pressedGear(sheet)) === null, "사진의 기종과 맞는 장비가 없으면 아무것도 고르지 않는다")
    const suggest = sheet.locator(".gear-suggest")
    const suggestText = await suggest.innerText().catch(() => "")
    check(suggestText === "'Galaxy S23 Ultra' 장비로 저장", `사진의 폰 이름으로 저장하자고 한다 (${suggestText})`)

    // 휴대폰 키보드가 올라온 것처럼 화면 높이를 줄인다
    if (kind === "mobile") await page.setViewportSize({ width: 390, height: 460 })
    await sheet.getByRole("button", { name: "+ 새 장비" }).click({ timeout: 3_000 }).catch(() => {})
    const panel = page.locator(".bb .gear-panel")
    await panel.waitFor({ timeout: 3_000 }).catch(() => {})
    check(
      (await panel.getByLabel("이름").inputValue().catch(() => "")) === "Galaxy S23 Ultra" &&
        (await panel.getByLabel("본체").inputValue().catch(() => "")) === "Galaxy S23 Ultra",
      "새 장비는 이전 폰의 이름으로 채운다",
    )
    await panel.getByLabel("이름").fill("이전 폰", { timeout: 3_000 }).catch(() => {})
    await panel.getByLabel("그 밖의 장비").focus({ timeout: 3_000 }).catch(() => {})
    check(await saveVisible(panel), "키보드로 화면이 줄어도 저장 버튼이 보인다")
    await panel.getByRole("button", { name: "저장", exact: true }).click({ timeout: 3_000 }).catch(() => {})
    await panel.waitFor({ state: "detached", timeout: 5_000 }).catch(() => {})
    if (kind === "mobile") await page.setViewportSize(VIEWPORTS.mobile.viewport)
    const created = reports.server.gears.find((gear) => gear.name === "이전 폰")
    check(created?.body === "Galaxy S23 Ultra", `이전 폰 장비를 만든다 ${JSON.stringify(created)}`)
    check((await pressedGear(sheet)) === "이전 폰", "만든 장비가 바로 골라진다")
    check((await suggest.count()) === 0, "골랐으면 제안은 사라진다")
    await sheet.getByRole("button", { name: "남기기", exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 20_000 }).catch(() => {})
    check(created && reports.server.creates[0]?.gearSetId === created.gearSetId, "이전 폰 장비로 사진을 붙인다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 계정 메뉴의 '내 장비'에서 장비를 만들고 고치고 지운다. 후기 시트와 같은 패널을 쓰고, 뒤로 가기는 패널부터 닫는다 */
  async gearSets(browser, kind) {
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const reports = fakeReports({ now: tapeNow, origin: BASE, nickname: "별지기" })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
      },
    })
    const account = page.locator(".bb .acct.on")
    await account.waitFor({ timeout: 30_000 })
    await account.click()
    await page.getByRole("menuitem", { name: "내 장비" }).click()
    const sheet = page.locator(".bb .sheet")
    const panel = page.locator(".bb .gear-panel")
    await sheet.getByRole("button", { name: "+ 새 장비" }).click()
    await panel.waitFor({ timeout: 3_000 }).catch(() => {})
    check((await panel.getAttribute("aria-label").catch(() => null)) === "새 장비", "내 장비 시트도 같은 패널로 연다")
    await panel.getByLabel("이름").fill("A7M4 + 14mm")
    await panel.getByLabel("본체").fill("Sony A7M4")
    await panel.getByLabel("렌즈").fill("14mm f/1.8")
    await panel.getByLabel("그 밖의 장비").fill("삼각대")
    check((await panel.getByLabel("이름").getAttribute("maxlength")) === "40", "장비 칸은 40자까지다")
    await panel.getByRole("button", { name: "저장", exact: true }).click()
    await sheet.locator(".gear-list li").first().waitFor({ timeout: 5_000 }).catch(() => {})
    const row = await sheet.locator(".gear-list li").first().innerText().catch(() => "")
    check(row.includes("A7M4 + 14mm") && row.includes("Sony A7M4 · 14mm f/1.8 · 삼각대"), `만든 장비가 목록에 보인다 (${row.replace(/\s+/g, " ")})`)
    check(reports.server.gears[0]?.extras === "삼각대", "장비를 서버에 저장한다")

    await sheet.getByRole("button", { name: "수정", exact: true }).click()
    await panel.waitFor({ timeout: 3_000 }).catch(() => {})
    await page.goBack()
    await settle(page, 600)
    check((await panel.count()) === 0 && (await sheetCount(page)) === 1, "뒤로 가기는 패널만 닫고 내 장비 시트는 남긴다")
    await sheet.getByRole("button", { name: "수정", exact: true }).click()
    await panel.getByLabel("이름").fill("A7M4 + 20mm")
    await panel.getByLabel("렌즈").fill("20mm f/1.8")
    await panel.getByRole("button", { name: "저장", exact: true }).click()
    await page.waitForFunction(() => document.querySelector(".bb .sheet .gear-list li")?.textContent?.includes("20mm"), null, { timeout: 5_000 }).catch(() => {})
    check(reports.server.gears[0]?.name === "A7M4 + 20mm" && (await sheet.locator(".gear-list li").first().innerText()).includes("A7M4 + 20mm"), "고친 장비가 보인다")
    await sheet.getByRole("button", { name: "삭제", exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet .gear-list li").length === 0, null, { timeout: 5_000 }).catch(() => {})
    check(reports.server.gears.length === 0 && (await sheet.locator(".gear-list li").count()) === 0, "지운 장비는 목록에서 빠진다")
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0 && page.url().startsWith(BASE), "장비 시트도 뒤로 가기로 닫힌다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 볼 수 있는 시간이 몇 시간뿐인 밤에도 밤 띠가 보통 밤보다 높아지지 않는다. 띠는 화면 너비로 늘어나는데, 칸이 적은 밤을
   * 같은 칸 너비로 그리면 그림이 좁아져 띠가 두세 배로 높아지던 버그를 다시 밟는다. 녹화본의 밤은 칸이 적은 밤이다.
   */
  async shortNight(browser, kind) {
    const { context, page, errors } = await open(browser, kind)
    const band = page.locator(".bb .band svg:visible").first()
    await band.waitFor({ timeout: 15_000 })
    const { width, height, cells } = await band.evaluate((svg) => {
      const rect = svg.getBoundingClientRect()
      const axis = svg.closest(".band")?.querySelectorAll(".band-axis span").length ?? 0
      return { width: rect.width, height: rect.height, cells: axis }
    })
    // 칸 12개짜리 밤의 비율: 높이 72, 너비 8 * 2 + 12 * 46
    const limit = (width * 72) / (8 * 2 + 12 * 46) + 1
    console.log(`  밤 띠 ${Math.round(width)}x${Math.round(height)}px, 눈금 ${cells}개`)
    check(height <= limit, `밤 띠 높이가 칸 12개짜리 밤보다 높지 않다 (${Math.round(height)}px, 한도 ${Math.round(limit)}px)`)
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 추천을 처음 받는 동안 별 궤적 그림이 보이고, 넓은 화면에서는 빈 목록 칸 없이 오른쪽 두 칸을 다 쓴다.
   * 추천이 오면 그림이 사라지고 카드와 목록 두 칸으로 돌아온다. 추천 응답은 그림을 본 뒤에 풀어 준다.
   */
  async loadingSky(browser, kind) {
    let release = () => {}
    const gate = new Promise((resolve) => (release = resolve))
    const hold = (context) =>
      context.route(/\/api\/v1\/recommendations\//, async (route) => {
        await gate
        await route.fallback()
      })
    const { context, page, errors } = await open(browser, kind, { setup: hold, ready: ".bb .skeleton canvas" })
    await settle(page, 1500)
    const layout = () =>
      page.evaluate(() => {
        const panel = document.querySelector(".bb .panel")
        const skeleton = document.querySelector(".bb .skeleton")
        return {
          cols: panel?.dataset.cols ?? null,
          aside: Boolean(panel?.querySelector(":scope > aside")),
          panel: panel?.getBoundingClientRect().width ?? 0,
          skeleton: skeleton?.getBoundingClientRect().width ?? 0,
        }
      })
    // 하늘 바탕보다 밝은 점(궤적)이 그려졌는지 본다
    const lit = await page.evaluate(() => {
      const canvas = document.querySelector(".bb .skeleton canvas")
      const ctx = canvas?.getContext("2d")
      if (!canvas || !ctx || canvas.width === 0) return 0
      const { data } = ctx.getImageData(0, 0, canvas.width, Math.floor(canvas.height * 0.6))
      let count = 0
      for (let index = 0; index < data.length; index += 4) if (data[index] + data[index + 1] + data[index + 2] > 240) count++
      return count
    })
    check(lit > 50, `기다리는 동안 별 궤적을 그린다 (밝은 점 ${lit}개)`)
    const waiting = await layout()
    check(!waiting.aside, "받는 동안에는 빈 목록 칸을 두지 않는다")
    if (kind === "desktop") {
      check(waiting.skeleton >= waiting.panel - 24, `넓은 화면에서 그림이 두 칸을 다 쓴다 (${Math.round(waiting.skeleton)}/${Math.round(waiting.panel)}px)`)
    }
    release()
    await page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 60_000 })
    const loaded = await layout()
    check((await page.locator(".bb .skeleton").count()) === 0, "추천이 오면 그림이 사라진다")
    check(loaded.aside, "추천이 오면 후보 목록 칸이 생긴다")
    if (kind === "desktop") check(loaded.cols === "2", "넓은 화면에서 카드와 목록 두 칸으로 돌아온다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 근처와 전국 목록의 후기에도 닉네임 옆에 그 사람의 달이 붙고, 닉네임을 누르면 후기 화면 위에 프로필이 열린다.
   * 이 장소의 후기에서만 프로필이 열리고 근처·전국 목록의 닉네임은 눌리지 않던 것을 다시 밟지 않는다.
   */
  async placedProfile(browser, kind) {
    const tonight = tapeTonight()
    const profiles = {
      21: { nickname: "은하수 사냥꾼", moon: "GIBBOUS", nights: 18, photos: 4, reports: [{ spotId: 777, spotName: "다른 명소", nightDate: addDays(tonight, -1), outcome: "CLEAR" }] },
      22: { nickname: "밤산책", moon: "CRESCENT", nights: 2, photos: 0, reports: [{ spotId: null, nightDate: addDays(tonight, -2), outcome: "CLOUDED" }] },
    }
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      profiles,
      seed: [{ nickname: "지나가는 사람", memberId: 9, moon: "HALF", nightDate: addDays(tonight, -3), outcome: "CLEAR" }],
      placed: [
        { nickname: "은하수 사냥꾼", memberId: 21, moon: "GIBBOUS", nightDate: addDays(tonight, -1), outcome: "CLEAR", spotId: 777, spotTitle: "다른 명소", latitude: 37.65, longitude: 128.7, locationPublic: true, distanceKm: 3 },
        { nickname: "밤산책", memberId: 22, moon: "CRESCENT", nightDate: addDays(tonight, -2), outcome: "CLOUDED", areaName: "강릉시 왕산면", distanceKm: 2 },
      ],
    })
    const { context, page, errors } = await open(browser, kind, { setup: (context) => reports.setup(context) })
    const screen = await openReviews(page)
    await page.waitForFunction(() => document.querySelectorAll(".bb .reviews .review-sec").length === 2, null, { timeout: 10_000 }).catch(() => {})
    const near = screen.locator(".review-sec").nth(1)
    const stages = await near.locator(".review-who .moon-badge").evaluateAll((nodes) => nodes.map((node) => node.dataset.stage))
    check(stages.join(",") === "GIBBOUS,CRESCENT", `근처 목록의 후기에도 닉네임 옆에 달이 있다 (${stages.join(",")})`)

    const profile = page.locator(".bb .profile")
    const nearName = near.getByRole("button", { name: /^밤산책/ })
    check((await nearName.count()) === 1, "근처 목록의 닉네임이 프로필을 여는 버튼이다")
    await nearName.click({ timeout: 5_000 }).catch(() => {})
    await page.waitForFunction(() => /밤산책/.test(document.querySelector(".bb .profile .reviews-head")?.textContent ?? ""), null, { timeout: 5_000 }).catch(() => {})
    check((await profile.locator(".reviews-head").innerText().catch(() => "")).includes("밤산책"), "근처 목록에서 닉네임을 누르면 그 사람의 프로필이 열린다")
    check(reports.server.profileGets.some((get) => get.memberId === 22), "근처 후기의 회원 번호로 프로필을 받는다")
    await page.keyboard.press("Escape")
    await page.waitForFunction(() => !document.querySelector(".bb .profile"), null, { timeout: 3_000 }).catch(() => {})
    check((await profile.count()) === 0 && (await screen.isVisible()), "Esc는 프로필만 닫고 후기 화면은 남는다")

    await screen.getByRole("button", { name: "전국", exact: true }).click()
    await page.waitForFunction(() => document.querySelector(".bb .reviews-title h2")?.textContent === "전국 후기", null, { timeout: 5_000 }).catch(() => {})
    await page.waitForFunction(() => document.querySelectorAll(".bb .reviews .review").length > 0, null, { timeout: 5_000 }).catch(() => {})
    const first = screen.locator(".review").first()
    check((await first.locator(".review-who .moon-badge").getAttribute("data-stage").catch(() => null)) === "GIBBOUS", "전국 목록의 후기에도 닉네임 옆에 달이 있다")
    await first.getByRole("button", { name: /^은하수 사냥꾼/ }).click({ timeout: 5_000 }).catch(() => {})
    await page.waitForFunction(() => /은하수 사냥꾼/.test(document.querySelector(".bb .profile .reviews-head")?.textContent ?? ""), null, { timeout: 5_000 }).catch(() => {})
    check((await profile.locator(".reviews-head").innerText().catch(() => "")).includes("은하수 사냥꾼"), "전국 목록에서 닉네임을 누르면 그 사람의 프로필이 열린다")
    if ((await profile.count()) === 1) {
      await page.goBack()
      await page.waitForFunction(() => !document.querySelector(".bb .profile"), null, { timeout: 3_000 }).catch(() => {})
      check((await profile.count()) === 0 && (await screen.isVisible()), "뒤로 가기는 프로필만 닫는다")
    }
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 명소가 아닌 자리의 후기 카드. 검색한 자리를 북마크하고 바로 목록에서 열어도, 북마크 목록에서 열어도 장소 화면에 근처 후기
   * 카드가 있고, 누르면 그 자리의 후기 화면이 열린다. 새로 고쳐도 같은 장소와 같은 카드가 남는다.
   * 버그: 명소가 아니면 카드가 없었고, 새로 고치면 장소 화면이 그 밤의 1위 명소로 바뀌어 그 명소의 카드가 보였다.
   */
  async customPlaceCard(browser, kind) {
    const tonight = tapeTonight()
    const spot = { name: "정천면망향의광장", address: "전북특별자치도 진안군 정천면 모정리", lat: 36.4336, lon: 126.356 }
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      placed: [{ nickname: "밤산책", nightDate: addDays(tonight, -3), outcome: "CLEAR", areaName: "진안군 정천면", distanceKm: 1 }],
    })
    const setupPlace = (bookmarks) => async (context) => {
      await members.setup(context)
      await reports.setup(context)
      await fakeCustomPlace({ spot, bookmarks }).setup(context)
    }
    /** 장소 화면이 그 자리를 보이고, 근처 후기 카드가 있고, 누르면 그 자리의 후기 화면이 열리는지 */
    const checkCard = async (page, when) => {
      await page
        .waitForFunction((name) => document.querySelector(".bb .tonight .sky-text h1")?.textContent === name, spot.name, { timeout: 15_000 })
        .catch(() => {})
      check((await heroName(page)) === spot.name, `${when} 장소 화면이 그 자리다 (${await heroName(page)})`)
      const card = page.locator(".bb .place-view .review-card")
      await page
        .waitForFunction(() => document.querySelector(".bb .place-view .review-card")?.textContent?.includes("근처 후기"), null, { timeout: 15_000 })
        .catch(() => {})
      const text = (await card.innerText({ timeout: 1_000 }).catch(() => "")).replace(/\s+/g, " ")
      check(text.includes("근처 후기 1개") && text.includes("밤산책"), `${when} 근처 후기 카드가 보인다 (${text})`)
      if ((await card.count()) === 0) return
      const before = reports.server.nearbyQueries.length
      await card.click()
      const screen = page.locator(".bb .reviews")
      await screen.waitFor({ timeout: 5_000 }).catch(() => {})
      check((await screen.getAttribute("aria-label", { timeout: 1_000 }).catch(() => null)) === `${spot.name} 후기`, `${when} 카드를 누르면 그 자리의 후기 화면이 열린다`)
      await settle(page, 600)
      const query = reports.server.nearbyQueries.slice(before).find((item) => item.lat !== undefined)
      check(
        Boolean(query) && Math.abs(Number(query.lat) - spot.lat) < 1e-4 && Math.abs(Number(query.lon) - spot.lon) < 1e-4 && query.spotId === undefined,
        `${when} 그 좌표로 근처 후기를 묻는다 ${JSON.stringify(query)}`,
      )
      check(await screen.getByRole("button", { name: "후기 남기기" }).isVisible().catch(() => false), `${when} 그 자리의 후기를 남길 수 있다`)
      await page.keyboard.press("Escape")
      await page.waitForFunction(() => !document.querySelector(".bb .reviews"), null, { timeout: 3_000 }).catch(() => {})
    }
    const reloadAndCheck = async (page, errors, when) => {
      await page.reload({ waitUntil: "domcontentloaded" })
      await page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
      await checkCard(page, when)
      check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    }

    // 검색한 자리를 북마크하고 바로 목록에서 연다
    const fresh = []
    let opened = await open(browser, kind, { setup: setupPlace(fresh) })
    let page = opened.page
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    if (kind === "mobile") await page.getByRole("tab", { name: "지도" }).click()
    await page.getByRole("combobox", { name: "지도에서 장소 검색" }).fill("정천면 망향의 광장")
    await page.getByRole("option", { name: new RegExp(spot.name) }).first().click()
    const pickCard = page.locator(".bb .pickcard")
    await pickCard.waitFor({ timeout: 10_000 })
    await pickCard.getByRole("button", { name: "북마크", exact: true }).click()
    const sheet = page.locator(".bb .sheet")
    await sheet.waitFor({ timeout: 5_000 })
    await sheet.getByRole("button", { name: "북마크", exact: true }).click()
    await page.getByText("북마크했어요").first().waitFor({ timeout: 10_000 })
    check(fresh.length === 1 && fresh[0].type === "CUSTOM", "명소가 아닌 자리로 북마크한다")
    const row = page.locator(".bb .row:visible", { hasText: spot.name }).first()
    await row.waitFor({ timeout: 15_000 })
    await row.click()
    await checkCard(page, "북마크하고 바로 열면")
    await reloadAndCheck(page, opened.errors, "새로 고친 뒤에도")
    await opened.context.close()

    // 북마크 목록에서 연다
    const saved = [{ bookmarkId: 501, type: "CUSTOM", spotId: null, name: spot.name, address: spot.address, latitude: spot.lat, longitude: spot.lon, memo: null }]
    opened = await open(browser, kind, { setup: setupPlace(saved) })
    page = opened.page
    const mine = page.locator(".bb .my-row", { hasText: spot.name })
    await mine.waitFor({ timeout: 30_000 })
    await mine.click()
    await checkCard(page, "북마크 목록에서 열면")
    await reloadAndCheck(page, opened.errors, "북마크 목록에서 연 뒤 새로 고쳐도")
    // 새로 고친 뒤에도 뒤로 가기는 사이트를 떠나지 않고 장소 화면을 닫는다
    await page.goBack()
    await page
      .waitForFunction((name) => { const h = document.querySelector(".bb .tonight .sky-text h1"); return h && h.textContent !== name }, spot.name, { timeout: 30_000 })
      .catch(() => {})
    const after = await heroName(page).catch(() => "")
    check(after !== "" && after !== spot.name && page.url().startsWith(BASE), `새로 고친 뒤 뒤로 가면 장소 화면이 닫힌다 (${after})`)
    await opened.context.close()
  },
  /**
   * 검색한 자리를 두 번 북마크하지 않는다. 한 번 북마크한 뒤 같은 곳을 다시 검색하면 고른 위치 카드가 "북마크됨"으로 보이고,
   * 누르면 저장한 북마크를 연다. 내 장소 목록에는 한 줄만 있다. 화면이 모르는 사이에 저장된 곳(다른 기기)이라 백엔드가 409로
   * 막으면, 오류를 띄우지 않고 이미 북마크한 곳이라고 알린 뒤 목록을 다시 받는다.
   * 버그: 고른 위치 카드가 늘 "북마크"를 보여 줘서 같은 곳이 북마크 목록에 세 줄로 쌓였다.
   */
  async customBookmarkOnce(browser, kind) {
    const spot = { name: "정천면망향의광장", address: "전북특별자치도 진안군 정천면 모정리", lat: 36.4336, lon: 126.356 }
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const search = async (page) => {
      const box = page.getByRole("combobox", { name: "지도에서 장소 검색" })
      await box.fill("")
      await box.fill("정천면 망향의 광장")
      await page.getByRole("option", { name: new RegExp(spot.name) }).first().click()
      const card = page.locator(".bb .pickcard")
      await card.waitFor({ timeout: 10_000 })
      return card
    }
    const bookmarkFromCard = async (page, card) => {
      await card.getByRole("button", { name: "북마크", exact: true }).click()
      const sheet = page.locator(".bb .sheet")
      await sheet.waitFor({ timeout: 5_000 })
      await sheet.getByRole("button", { name: "북마크", exact: true }).click()
    }
    const toList = async (page) => {
      if (kind === "mobile") await page.getByRole("tab", { name: "추천" }).click()
    }
    const toMap = async (page) => {
      if (kind === "mobile" && !(await page.getByRole("combobox", { name: "지도에서 장소 검색" }).isVisible().catch(() => false))) {
        await page.getByRole("tab", { name: "지도" }).click()
      }
    }

    // 1. 서버가 몇 번이든 받아도(예전 백엔드) 화면이 같은 곳을 다시 저장하지 않는다
    const saved = []
    const server = fakeCustomPlace({ spot, bookmarks: saved })
    let opened = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await server.setup(context)
      },
    })
    let page = opened.page
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    await toMap(page)
    await bookmarkFromCard(page, await search(page))
    await page.getByText("북마크했어요").first().waitFor({ timeout: 10_000 })
    check(saved.length === 1, `처음 북마크하면 하나 저장된다 (${saved.length})`)
    // 내 장소의 이번 주를 다시 받을 때까지 기다린다
    await toList(page)
    await page.locator(".bb .my-row", { hasText: spot.name }).first().waitFor({ timeout: 15_000 }).catch(() => {})
    await settle(page, 1500)
    // 새로 고치지 않은 채로, 북마크 묶음과 후보 목록에 그곳이 한 줄씩만 있다
    const firstMine = await page.locator(".bb .my-row:visible", { hasText: spot.name }).count()
    const firstRanked = await page.locator(".bb .row.ranked:visible", { hasText: spot.name }).count()
    check(firstMine === 1, `북마크하고 바로 본 북마크 묶음에 한 줄이다 (${firstMine})`)
    check(firstRanked <= 1, `북마크하고 바로 본 후보 목록에도 한 줄을 넘지 않는다 (${firstRanked})`)
    await toMap(page)
    let card = await search(page)
    const done = card.getByRole("button", { name: "북마크됨" })
    await done.waitFor({ timeout: 10_000 }).catch(() => {})
    check(await done.isVisible().catch(() => false), "같은 곳을 다시 검색하면 고른 위치 카드가 북마크됨이다")
    check((await done.getAttribute("aria-pressed").catch(() => null)) === "true", "북마크됨 버튼은 눌린 상태다")
    // 예전 화면처럼 북마크 버튼이 남아 있으면 눌러 본다. 목록에 두 줄이 생기면 실패다
    const again = card.getByRole("button", { name: "북마크", exact: true })
    if (await again.isVisible().catch(() => false)) {
      await bookmarkFromCard(page, card)
      await settle(page, 1500)
    }
    check(saved.length === 1, `같은 곳을 두 번 북마크하지 않는다 (${saved.length})`)
    await settle(page, 800)
    await toList(page)
    const rows = await page.locator(".bb .my-row:visible", { hasText: spot.name }).count()
    const ranked = await page.locator(".bb .row.ranked:visible", { hasText: spot.name }).count()
    check(rows === 1, `북마크 목록에 그곳이 한 줄이다 (${rows})`)
    check(ranked <= 1, `후보 목록에도 한 줄을 넘지 않는다 (${ranked})`)
    await toMap(page)
    card = await search(page)
    if (await done.isVisible().catch(() => false)) {
      await done.click()
      await page
        .waitForFunction((name) => document.querySelector(".bb .tonight .sky-text h1")?.textContent === name, spot.name, { timeout: 10_000 })
        .catch(() => {})
      check((await heroName(page)) === spot.name, `북마크됨을 누르면 그 북마크가 장소 화면에 열린다 (${await heroName(page)})`)
      const pill = page.locator(".bb .place-view").getByRole("button", { name: /^북마크됨/ }).first()
      check((await pill.getAttribute("aria-pressed").catch(() => null)) === "true", "열린 장소 화면의 북마크 버튼도 눌린 상태다")
    }
    check(opened.errors.length === 0, `콘솔 오류가 없다 ${opened.errors.join(" / ")}`)
    await opened.context.close()

    // 2. 화면이 모르는 사이에 저장된 곳이라 서버가 409로 막으면 이미 북마크한 곳으로 다룬다
    const elsewhere = [{ bookmarkId: 701, type: "CUSTOM", spotId: null, name: spot.name, address: spot.address, latitude: spot.lat, longitude: spot.lon, memo: null }]
    const strict = fakeCustomPlace({ spot, bookmarks: elsewhere, conflictWithin: 50, hideFromMine: true })
    opened = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await strict.setup(context)
      },
    })
    page = opened.page
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    await toMap(page)
    card = await search(page)
    await settle(page, 600)
    const mineBefore = strict.stats.mine
    await bookmarkFromCard(page, card)
    // 알림은 몇 초 뒤 사라지므로, 어느 쪽이든 뜨는 대로 본다
    await page.getByText(/이미 북마크한 곳이에요|북마크하지 못했어요/).first().waitFor({ timeout: 10_000 }).catch(() => {})
    check(strict.stats.posts === 1, `저장을 한 번 보냈다 (${strict.stats.posts})`)
    check(await page.getByText("이미 북마크한 곳이에요").first().isVisible().catch(() => false), "409면 이미 북마크한 곳이라고 알린다")
    check((await page.getByText("북마크하지 못했어요").count()) === 0, "409를 오류로 띄우지 않는다")
    check((await page.locator(".bb .sheet").count()) === 0, "저장 시트가 닫힌다")
    await settle(page, 1500)
    check(strict.stats.mine > mineBefore, `내 장소를 다시 받는다 (${mineBefore} -> ${strict.stats.mine})`)
    check(elsewhere.length === 1, `서버의 북마크는 그대로 하나다 (${elsewhere.length})`)
    const real = opened.errors.filter((text) => !/status of 409/.test(text) && !/\[addBookmark\]/.test(text))
    check(real.length === 0, `409 말고 다른 콘솔 오류가 없다 ${real.join(" / ")}`)
    await opened.context.close()
  },
  /**
   * 후기를 올리는 동안. 남기기 버튼 안에 도는 표시와 "올리는 중 1/1"이 보이고, 사진 줄에는 그 파일을 올리는 중이라고 적힌다.
   * 그동안은 버튼을 다시 누를 수 없고 Esc, 바깥 누르기, 닫기, 뒤로 가기로 시트가 닫히지 않는다. 다 올리면 닫히고 기록이
   * 맞아서, 한 번 더 뒤로 가면 후기 화면이 닫힌다. 올리지 못한 파일이 있으면 시트를 연 채 그 파일만 다시 올린다.
   */
  async uploadProgress(browser, kind) {
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const reports = fakeReports({ now: tapeNow, origin: BASE, nickname: "별지기" })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
      },
    })
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    const sheet = await openReportWithPhoto(page, { name: "DSC01234.JPG", mimeType: "image/jpeg", buffer: STAR_PHOTO })
    const screen = page.locator(".bb .reviews")
    reports.server.holdUploads()
    const send = sheet.getByRole("button", { name: "남기기", exact: true })
    await send.click()
    const busy = sheet.locator(".btn.send[aria-busy='true']")
    await busy.waitFor({ timeout: 10_000 }).catch(() => {})
    await page.waitForFunction(() => document.querySelector(".bb .sheet .btn.send")?.textContent?.includes("올리는 중"), null, { timeout: 10_000 }).catch(() => {})
    const label = (await busy.innerText().catch(() => "")).trim()
    check(label === "올리는 중 1/1", `올리는 동안 버튼에 몇 번째를 올리는지 보인다 (${label})`)
    check((await busy.locator(".spinner").count()) === 1, "버튼 안에 도는 표시가 있다")
    const spinning = await busy.locator(".spinner").evaluate((node) => getComputedStyle(node).animationName).catch(() => "")
    check(spinning === "bb-spin", `도는 표시가 돈다 (${spinning})`)
    check(await busy.isDisabled(), "올리는 동안은 버튼을 다시 누를 수 없다")
    const row = (await sheet.locator(".media-pick li").first().innerText().catch(() => "")).replace(/\s+/g, " ")
    check(row.includes("올리는 중"), `사진 줄에 그 파일을 올리는 중이라고 적힌다 (${row})`)
    await page.keyboard.press("Escape")
    await settle(page, 300)
    check((await sheetCount(page)) === 1, "올리는 동안 Esc로 닫히지 않는다")
    await page.mouse.click(5, 5)
    await settle(page, 300)
    check((await sheetCount(page)) === 1, "올리는 동안 바깥을 눌러도 닫히지 않는다")
    check(await sheet.getByRole("button", { name: "닫기" }).isDisabled().catch(() => false), "올리는 동안 닫기 버튼이 잠긴다")
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 1 && page.url().startsWith(BASE), "올리는 동안 뒤로 가기로 닫히지 않는다")
    check(reports.server.puts.length === 1 && reports.server.creates.length === 1, "버튼을 여러 번 눌러도 한 번만 남긴다")
    reports.server.releaseUploads()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 20_000 }).catch(() => {})
    check((await sheetCount(page)) === 0 && reports.server.completes.length === 1, "다 올리면 시트가 닫힌다")
    await page.goBack()
    await settle(page, 600)
    check((await screen.count()) === 0 && page.url().startsWith(BASE), "그 뒤의 뒤로 가기는 후기 화면을 닫는다(막은 뒤로 가기가 기록을 어긋내지 않았다)")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()

    // 올리지 못한 파일은 시트를 연 채 그 파일만 다시 올린다
    const failing = fakeReports({ now: tapeNow, origin: BASE, nickname: "별지기", failUploads: 1 })
    const again = await open(browser, kind, {
      setup: async (context) => {
        await fakeMembers({ nickname: "별지기", provider: "LOCAL" }).setup(context)
        await failing.setup(context)
      },
    })
    await again.page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    const retrySheet = await openReportWithPhoto(again.page, { name: "DSC01234.JPG", mimeType: "image/jpeg", buffer: STAR_PHOTO })
    await retrySheet.getByRole("button", { name: "남기기", exact: true }).click()
    const retry = retrySheet.getByRole("button", { name: "다시 올리기" })
    await retry.waitFor({ timeout: 10_000 }).catch(() => {})
    check((await sheetCount(again.page)) === 1 && (await retry.count()) === 1, "올리지 못한 파일이 있으면 시트를 연 채 다시 올리게 한다")
    check((await retrySheet.locator(".upload-failed").innerText().catch(() => "")).includes("1개를 올리지 못했어요"), "몇 개를 올리지 못했는지 짧게 알린다")
    check((await retrySheet.locator('.media-pick li[data-upload="failed"]').count()) === 1, "사진 줄에 올리지 못한 파일이 보인다")
    await retry.click()
    await again.page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 20_000 }).catch(() => {})
    check((await sheetCount(again.page)) === 0, "다시 올려 다 올라가면 시트가 닫힌다")
    check(failing.server.puts.length === 1 && failing.server.creates.length === 2 && failing.server.completes.length === 1, `후기는 한 번만 남기고 실패한 파일만 다시 올린다 (${failing.server.puts.length}, ${failing.server.creates.length})`)
    check(again.errors.filter((message) => !/status of 500/.test(message)).length === 0, `콘솔 오류가 없다 ${again.errors.join(" / ")}`)
    await again.context.close()
  },

  /**
   * 머리의 로고. 장소 화면에서 누르면 장소 화면이 닫히고 목록의 맨 위로 간다. 쌓아 둔 기록도 되돌려서 그 뒤의 뒤로 가기는
   * 닫은 층을 다시 열지 않고 사이트를 떠난다. 좁은 화면의 지도 탭에서 누르면 추천 탭으로 간다.
   */
  async logoHome(browser, kind) {
    const { context, page, errors } = await open(browser, kind)
    const logo = page.getByRole("link", { name: "처음으로" })
    check((await logo.count()) === 1, "로고는 처음으로 가는 링크다")
    const top = await heroName(page)
    const row = page.locator(".bb .side .row").nth(1)
    const rowName = (await row.locator(".row-name").innerText()).split("\n")[0].trim()
    await row.click()
    await settle(page)
    check((await heroName(page)) === rowName, `장소를 열었다 (${rowName})`)
    if (kind === "mobile") await page.evaluate(() => window.scrollTo({ top: 600 }))
    await logo.click()
    await settle(page)
    check((await heroName(page)) === top, `로고를 누르면 장소 화면이 닫히고 1위 "${top}"로 돌아온다`)
    const scrolled = kind === "mobile" ? await page.evaluate(() => window.scrollY) : await page.locator(".bb .panel > .view").first().evaluate((node) => node.scrollTop)
    check(scrolled === 0, `목록의 맨 위다 (${scrolled})`)
    await page.goBack()
    await settle(page, 600)
    check(page.url() === "about:blank", "그 뒤의 뒤로 가기는 장소 화면을 다시 열지 않고 사이트를 떠난다")
    await page.goForward()
    await page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
    await settle(page, 1500)

    // 장소 화면 위에 후기 화면을 열고 닫은 뒤에도 로고가 기록을 한 번에 되돌린다
    await page.locator(".bb .side .row").nth(1).click()
    await settle(page)
    const card = page.locator(".bb .place-view .review-card")
    if (await card.isVisible().catch(() => false)) {
      await openReviews(page)
      await page.keyboard.press("Escape")
      await settle(page, 400)
    }
    await page.getByRole("link", { name: "처음으로" }).click()
    await settle(page)
    check((await heroName(page)) === top, "후기 화면을 거친 장소 화면에서도 로고로 처음 화면에 간다")
    await page.locator(".bb .side .row").nth(1).click()
    await settle(page)
    await page.goBack()
    await settle(page, 600)
    check(page.url().startsWith(BASE) && (await heroName(page)) === top, "로고 뒤에 다시 연 장소는 뒤로 가기 한 번에 닫힌다")

    if (kind === "mobile") {
      await page.getByRole("tab", { name: "지도" }).click()
      await settle(page, 800)
      await page.getByRole("link", { name: "처음으로" }).click()
      await settle(page)
      check((await page.getByRole("tab", { name: "추천" }).getAttribute("aria-selected")) === "true", "지도 탭에서 로고를 누르면 추천 탭으로 간다")
      check((await heroName(page)) === top && (await page.evaluate(() => window.scrollY)) === 0, "목록의 맨 위가 보인다")
    }
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 후기 하나에 붙은 사진 여럿을 크게 보며 넘긴다. 휴대폰은 좌우로 끌면 손가락을 따라 움직이고 놓으면 넘어가며, 세로로 끌면
   * 넘어가지 않는다. PC는 양옆 화살표와 키보드 ←, →로 넘긴다. 처음과 끝에서는 멈추고 "2 / 3"처럼 위치가 보인다.
   * 이웃한 사진은 미리 받아 두고, 뒤로 가기로 닫힌다.
   */
  async mediaSwipe(browser, kind) {
    const tonight = tapeTonight()
    const photo = (mediaId) => ({
      mediaId,
      kind: "PHOTO",
      url: `https://img.fake-r2.test/seed/${mediaId}.jpg`,
      thumbUrl: `https://img.fake-r2.test/seed/${mediaId}-s.jpg`,
      contentType: "image/jpeg",
      width: 3000,
      height: 2000,
      durationSeconds: null,
      shot: null,
      gear: null,
      hidden: false,
    })
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      seedImage: STAR_PHOTO,
      seed: [{ nickname: "은하수 사냥꾼", nightDate: addDays(tonight, -1), outcome: "CLEAR", media: [photo(9201), photo(9202), photo(9203)] }],
    })
    const { context, page, errors } = await open(browser, kind, { setup: (context) => reports.setup(context) })
    const screen = await openReviews(page)
    await screen.locator(".report-thumb").first().click()
    const sheet = page.locator(".bb .sheet")
    const stage = sheet.locator(".media-stage")
    await stage.waitFor({ timeout: 5_000 })
    const count = () => sheet.locator(".media-count").innerText().catch(() => "")
    const shown = async () => {
      await settle(page, 450)
      return count()
    }
    check((await count()) === "1 / 3", `처음 연 사진의 위치가 보인다 (${await count()})`)
    // 넘어간 사진이 틀 안에 바로 놓였는지
    const aligned = async () => {
      const [box, current] = await Promise.all([stage.boundingBox(), sheet.locator(".media-slide[data-current]").boundingBox()])
      return box && current ? Math.abs(box.x - current.x) < 2 : false
    }
    await page.waitForFunction(() => document.querySelectorAll(".bb .media-slide img")[1]?.naturalWidth > 0, null, { timeout: 5_000 }).catch(() => {})
    check((await sheet.locator(".media-slide img").nth(1).evaluate((img) => img.naturalWidth).catch(() => 0)) > 0, "다음 사진을 미리 받아 둔다")

    if (kind === "desktop") {
      const next = sheet.getByRole("button", { name: "다음" })
      const prev = sheet.getByRole("button", { name: "이전" })
      check(await next.isVisible() && (await prev.isDisabled()), "PC에서는 양옆에 화살표가 있고 처음에서는 이전이 없다")
      await next.click()
      check((await shown()) === "2 / 3" && (await aligned()), "다음 화살표로 넘긴다")
      await page.keyboard.press("ArrowRight")
      check((await shown()) === "3 / 3" && (await aligned()), "키보드 →로 넘긴다")
      await page.keyboard.press("ArrowRight")
      check((await shown()) === "3 / 3" && (await next.isDisabled()), "끝에서는 더 넘어가지 않는다")
      await page.keyboard.press("ArrowLeft")
      check((await shown()) === "2 / 3", "키보드 ←로 돌아간다")
      await sheet.getByRole("button", { name: "1번째" }).click()
      check((await shown()) === "1 / 3", "점을 눌러 그 사진으로 간다")
    } else {
      check(!(await sheet.getByRole("button", { name: "다음" }).isVisible().catch(() => false)), "휴대폰에서는 화살표를 두지 않는다")
      const cdp = await context.newCDPSession(page)
      const box = await stage.boundingBox()
      const y = box.y + box.height / 2
      const touch = (type, x, yy = y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: yy }] })
      const swipe = async (from, to, { hold = false, toY = y } = {}) => {
        await touch("touchStart", from)
        for (let step = 1; step <= 8; step += 1) {
          await touch("touchMove", from + ((to - from) * step) / 8, y + ((toY - y) * step) / 8)
          await page.waitForTimeout(16)
        }
        if (hold) return
        await touch("touchEnd", to)
      }
      // 끄는 동안은 손가락을 따라 움직인다
      await swipe(box.x + box.width * 0.8, box.x + box.width * 0.45, { hold: true })
      const dragging = await stage.getAttribute("data-dragging")
      const moved = await sheet.locator(".media-slide").first().boundingBox()
      check(dragging === "true" && moved && moved.x < box.x - 50, `끄는 동안 사진이 손가락을 따라 움직인다 (${moved?.x} / ${box.x})`)
      await touch("touchEnd", box.x + box.width * 0.45)
      check((await shown()) === "2 / 3" && (await aligned()), "왼쪽으로 끌고 놓으면 다음 사진으로 넘어간다")
      await swipe(box.x + box.width * 0.5, box.x + box.width * 0.45)
      check((await shown()) === "2 / 3" && (await aligned()), "조금만 끌고 놓으면 제자리로 돌아온다")
      await swipe(box.x + box.width * 0.8, box.x + box.width * 0.2)
      check((await shown()) === "3 / 3", "한 번 더 끌면 마지막 사진이다")
      await swipe(box.x + box.width * 0.8, box.x + box.width * 0.2)
      check((await shown()) === "3 / 3" && (await aligned()), "끝에서는 더 넘어가지 않는다")
      await swipe(box.x + box.width * 0.2, box.x + box.width * 0.8)
      check((await shown()) === "2 / 3", "오른쪽으로 끌면 앞 사진으로 돌아간다")
      await swipe(box.x + box.width * 0.5, box.x + box.width * 0.55, { toY: y - 200 })
      check((await shown()) === "2 / 3", "세로로 끌면 넘어가지 않는다")
      const action = await stage.evaluate((node) => getComputedStyle(node).touchAction)
      check(action === "pan-y", `세로 스크롤은 브라우저에 맡기고 두 손가락 확대는 사진이 받는다 (${action})`)
    }
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0 && (await screen.isVisible().catch(() => false)), "크게 본 사진은 뒤로 가기로 닫히고 후기 화면이 남는다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 크게 본 사진을 더 확대한다. PC는 한 번, 휴대폰은 두 번 누르면 커지고 다시 누르면 돌아온다. 확대한 동안 옆으로 끌면 사진 안에서
   * 움직일 뿐 다음 사진으로 넘어가지 않고, 1배일 때는 넘어간다. 화살표나 ←, →로 넘기면 1배로 돌아온다.
   * PC는 휠과 +, -, 0 키로, 휴대폰은 두 손가락으로 벌려서도 확대한다.
   */
  async photoZoom(browser, kind) {
    const tonight = tapeTonight()
    const photo = (mediaId) => ({
      mediaId,
      kind: "PHOTO",
      url: `https://img.fake-r2.test/seed/${mediaId}.jpg`,
      thumbUrl: `https://img.fake-r2.test/seed/${mediaId}-s.jpg`,
      contentType: "image/jpeg",
      width: 3000,
      height: 2000,
      durationSeconds: null,
      shot: null,
      gear: null,
      hidden: false,
    })
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      seedImage: STAR_PHOTO,
      seed: [{ nickname: "은하수 사냥꾼", nightDate: addDays(tonight, -1), outcome: "CLEAR", media: [photo(9301), photo(9302), photo(9303)] }],
    })
    const { context, page, errors } = await open(browser, kind, { setup: (context) => reports.setup(context) })
    const screen = await openReviews(page)
    await screen.locator(".report-thumb").first().click()
    const sheet = page.locator(".bb .sheet")
    const stage = sheet.locator(".media-stage")
    await stage.waitFor({ timeout: 5_000 })
    await page.waitForFunction(() => document.querySelector(".bb .media-slide[data-current] img")?.naturalWidth > 0, null, { timeout: 5_000 }).catch(() => {})
    await settle(page, 450)
    const count = () => sheet.locator(".media-count").innerText().catch(() => "")
    const shown = async () => {
      await settle(page, 450)
      return count()
    }
    // 지금 사진이 그려진 폭을 틀의 폭에 견준다. 1배면 1이다
    const scale = async () => {
      await settle(page, 350)
      const [box, img] = await Promise.all([
        stage.boundingBox(),
        sheet.locator(".media-slide[data-current] img").evaluate((node) => node.getBoundingClientRect().width).catch(() => 0),
      ])
      return box ? Math.round((img / box.width) * 100) / 100 : 0
    }
    const box = await stage.boundingBox()
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    check((await scale()) === 1, `처음에는 1배다 (${await scale()})`)
    const cursor = await stage.evaluate((node) => getComputedStyle(node).cursor)
    check(cursor === "zoom-in", `사진 위의 포인터는 확대 모양이다 (${cursor})`)

    let zoomTap
    let drag
    if (kind === "desktop") {
      // PC는 확대 커서를 보고 한 번 누른다
      zoomTap = () => page.mouse.click(cx, cy)
      drag = async (from, to) => {
        await page.mouse.move(from, cy)
        await page.mouse.down()
        for (let step = 1; step <= 8; step += 1) {
          await page.mouse.move(from + ((to - from) * step) / 8, cy)
          await page.waitForTimeout(16)
        }
        await page.mouse.up()
      }
    } else {
      const cdp = await context.newCDPSession(page)
      const touch = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points })
      zoomTap = async () => {
        for (let tap = 0; tap < 2; tap += 1) {
          await touch("touchStart", [{ x: cx, y: cy }])
          await touch("touchEnd", [])
          await page.waitForTimeout(60)
        }
      }
      drag = async (from, to) => {
        await touch("touchStart", [{ x: from, y: cy }])
        for (let step = 1; step <= 8; step += 1) {
          await touch("touchMove", [{ x: from + ((to - from) * step) / 8, y: cy }])
          await page.waitForTimeout(16)
        }
        await touch("touchEnd", [])
      }
      // 두 손가락을 벌린다
      await touch("touchStart", [{ x: cx - 30, y: cy, id: 1 }, { x: cx + 30, y: cy, id: 2 }])
      for (let step = 1; step <= 8; step += 1) {
        await touch("touchMove", [{ x: cx - 30 - step * 10, y: cy, id: 1 }, { x: cx + 30 + step * 10, y: cy, id: 2 }])
        await page.waitForTimeout(16)
      }
      await touch("touchEnd", [])
      const pinched = await scale()
      check(pinched > 1.5, `두 손가락으로 벌리면 커진다 (${pinched}배)`)
      await zoomTap()
      check((await scale()) === 1, `확대한 뒤 누르면 1배로 돌아온다 (${await scale()})`)
    }

    await zoomTap()
    const zoomed = await scale()
    check(zoomed > 1.5, `누르면(PC는 한 번, 휴대폰은 두 번) 사진이 커진다 (${zoomed}배)`)
    const zoomedCursor = await stage.evaluate((node) => getComputedStyle(node).cursor)
    check(zoomedCursor === "grab", `확대한 사진 위의 포인터는 잡는 모양이다 (${zoomedCursor})`)
    const before = await sheet.locator(".media-slide[data-current] img").boundingBox()
    await drag(box.x + box.width * 0.8, box.x + box.width * 0.2)
    check((await shown()) === "1 / 3", `확대한 채로 옆으로 끌면 다음 사진으로 넘어가지 않는다 (${await count()})`)
    const after = await sheet.locator(".media-slide[data-current] img").boundingBox()
    check(before && after && after.x < before.x - 20, `대신 사진 안에서 움직인다 (${before?.x} → ${after?.x})`)
    check(after && after.x + after.width >= box.x + box.width - 1, `사진이 틀 밖으로 빠져나가지 않는다 (${after && after.x + after.width} / ${box.x + box.width})`)
    await zoomTap()
    check((await scale()) === 1, `다시 누르면 원래대로 돌아온다 (${await scale()})`)
    await drag(box.x + box.width * 0.8, box.x + box.width * 0.2)
    check((await shown()) === "2 / 3", `1배일 때는 끌어서 넘어간다 (${await count()})`)

    await zoomTap()
    check((await scale()) > 1.5, "넘어간 사진도 눌러 확대한다")
    if (kind === "desktop") await sheet.getByRole("button", { name: "다음" }).click()
    else await page.keyboard.press("ArrowRight")
    check((await shown()) === "3 / 3", "확대한 동안에도 화살표로 넘긴다")
    check((await scale()) === 1, `넘기면 1배로 돌아온다 (${await scale()})`)
    await page.keyboard.press("ArrowLeft")
    check((await shown()) === "2 / 3" && (await scale()) === 1, "돌아간 앞 사진도 1배다")

    if (kind === "desktop") {
      await page.mouse.move(cx, cy)
      await page.mouse.wheel(0, -400)
      const wheeled = await scale()
      check(wheeled > 1.2, `휠을 올리면 커진다 (${wheeled}배)`)
      await page.mouse.wheel(0, 4000)
      check((await scale()) === 1, `휠을 내리면 1배까지만 줄어든다 (${await scale()})`)
      await page.keyboard.press("+")
      check((await scale()) > 1.2, "+ 키로 커진다")
      await page.keyboard.press("0")
      check((await scale()) === 1, "0 키로 원래대로 돌아온다")
    }
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0, "뒤로 가기로 닫힌다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 후기의 다녀온 밤과 올린 날. 한참 지나 올린 후기는 닉네임 아래에 "2023년 8월 밤 · 11월 25일에 올림"처럼 둘을 나눠 적고,
   * 다녀온 다음 날까지 올린 후기는 다녀온 밤만 적는다. 장소 화면의 후기 카드에도 같은 줄이 있다.
   * 내 후기의 수정, 삭제는 닉네임 줄 오른쪽 구석의 회색 글자이고 테두리와 아이콘이 없다.
   */
  async reviewWhen(browser, kind) {
    const tonight = tapeTonight()
    const now = tapeNow()
    const daysAgo = (days) => new Date(now.getTime() - days * 86_400_000).toISOString()
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      nickname: "별지기",
      seed: [
        { nickname: "바로 올린 사람", nightDate: addDays(tonight, -1), outcome: "CLEAR", createdAt: daysAgo(0.1) },
        { nickname: "늦게 올린 사람", nightDate: "2023-08-12", outcome: "PARTLY", createdAt: daysAgo(5) },
      ],
      own: [{ nightDate: addDays(tonight, -20), outcome: "CLEAR", createdAt: daysAgo(2) }],
    })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
      },
    })
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    const cardWhen = page.locator(".bb .place-view .review-card .review-card-when")
    await cardWhen.waitFor({ timeout: 15_000 }).catch(() => {})
    check((await cardWhen.innerText().catch(() => "")) === "어젯밤", `후기 카드에 가장 최근 후기의 밤이 보인다 (${await cardWhen.innerText().catch(() => "")})`)
    const screen = await openReviews(page)
    const items = screen.locator(".review")
    // 가운데 점은 CSS가 그린다. 두 칸을 따로 읽어 잇는다
    const when = async (name) => {
      const line = items.filter({ hasText: name }).first().locator(".review-when")
      const parts = await line.locator("small").allInnerTexts().catch(() => [])
      return parts.map((part) => part.trim()).join(" · ")
    }
    const posted = new Date(now.getTime() - 5 * 86_400_000 + 9 * 3600_000)
    const late = `2023년 8월 밤 · ${posted.getUTCMonth() + 1}월 ${posted.getUTCDate()}일에 올림`
    check((await when("늦게 올린 사람")) === late, `한참 지나 올린 후기는 다녀온 밤과 올린 날을 나눠 적는다 (${await when("늦게 올린 사람")})`)
    check((await when("바로 올린 사람")) === "어젯밤", `다음 날까지 올린 후기는 다녀온 밤만 적는다 (${await when("바로 올린 사람")})`)
    const [nameBox, whenBox] = await Promise.all([
      items.filter({ hasText: "늦게 올린 사람" }).first().locator(".review-name").boundingBox(),
      items.filter({ hasText: "늦게 올린 사람" }).first().locator(".review-when").boundingBox(),
    ])
    check(nameBox && whenBox && whenBox.y >= nameBox.y + nameBox.height - 2, "날짜 줄은 닉네임 아래에 있다")

    const mine = items.filter({ hasText: "별지기" }).first()
    const edit = mine.getByRole("button", { name: "수정", exact: true })
    const remove = mine.getByRole("button", { name: "삭제", exact: true })
    check((await edit.count()) === 1 && (await remove.count()) === 1, "내 후기에는 수정과 삭제가 있다")
    const look = await edit.evaluate((node) => {
      const style = getComputedStyle(node)
      const date = getComputedStyle(node.closest(".review").querySelector(".review-date"))
      return { border: parseFloat(style.borderTopWidth), background: style.backgroundColor, height: node.getBoundingClientRect().height, icon: node.querySelectorAll("svg").length, gray: style.color === date.color }
    })
    check(look.border === 0 && look.icon === 0 && look.background === "rgba(0, 0, 0, 0)", `수정은 테두리도 배경도 아이콘도 없는 글자다 ${JSON.stringify(look)}`)
    check(look.gray, "수정은 날짜와 같은 흐린 회색 글자다")
    check(look.height >= 44, `누르는 자리가 44px 이상이다 (${look.height})`)
    const [editColor, removeColor] = await Promise.all([edit.evaluate((node) => getComputedStyle(node).color), remove.evaluate((node) => getComputedStyle(node).color)])
    check(editColor === removeColor && (await remove.locator("svg").count()) === 0, "삭제도 같은 회색 글자이고 아이콘이 없다")
    await remove.click()
    check((await mine.locator(".review-confirm").innerText().catch(() => "")) === "삭제할까요?", "삭제는 한 번 더 묻는다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },
  /**
   * 다녀온 사람의 사진이 먼저 보인다. 사진이 있는 명소는 장소 화면 맨 위가 그 사진이고, 넘겨 보고, 구석에 사진 수와 찍은 사람이
   * 있다. 목록 줄 왼쪽에 작은 사진이 붙고, 요약은 보이는 명소를 모아 한 번에 묻는다. 맨 위 사진을 누르면 사진·후기 탭이 열리고,
   * 격자에서 큰 사진을 열어 이 장소의 사진 사이를 넘기고 뒤로 가기로 닫는다. 밤을 바꿔도 받은 명소는 다시 묻지 않는다.
   */
  async photoFirst(browser, kind) {
    const tonight = tapeTonight()
    const photo = (mediaId) => ({
      mediaId,
      kind: "PHOTO",
      url: `https://img.fake-r2.test/seed/${mediaId}.jpg`,
      thumbUrl: `https://img.fake-r2.test/seed/${mediaId}-s.jpg`,
      contentType: "image/jpeg",
      width: 3000,
      height: 2000,
      durationSeconds: null,
      shot: null,
      gear: null,
      hidden: false,
    })
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      seedImage: STAR_PHOTO,
      photos: { 1: { count: 3 }, 2: { count: 12, nicknames: ["은하수 사냥꾼", "밤산책"] } },
      seed: [
        { nickname: "은하수 사냥꾼", nightDate: addDays(tonight, -1), outcome: "CLEAR", text: "주차장 끝이 가장 어두웠어요", media: [photo(9101), photo(9102)] },
        { nickname: "밤산책", nightDate: addDays(tonight, -6), outcome: "PARTLY", media: [photo(9103), photo(9104), photo(9105)] },
        { nickname: "새벽별", nightDate: addDays(tonight, -9), outcome: "CLEAR", media: [photo(9106), photo(9107), photo(9108)] },
        { nickname: "별마루", nightDate: addDays(tonight, -12), outcome: "CLEAR", media: [photo(9109), photo(9110), photo(9111), photo(9112)] },
      ],
    })
    const { context, page, errors } = await open(browser, kind, { setup: (context) => reports.setup(context) })
    const hero = page.locator(".bb .place-view .tonight .sky")
    await hero.locator(".hero-photos img").first().waitFor({ timeout: 15_000 }).catch(() => {})
    check((await hero.locator(".hero-photos img.photo").count()) === 5, "사진이 있는 명소는 맨 위가 다녀온 사람의 사진 다섯 장이다")
    check((await hero.locator("svg.art").count()) === 0, "그때는 하늘 그림을 그리지 않는다")
    check((await hero.locator(".hero-count").innerText().catch(() => "")).includes("사진 12"), "구석에 모두 몇 장인지 적는다")
    const by = hero.locator(".hero-by")
    check((await by.innerText().catch(() => "")) === "은하수 사냥꾼", "지금 사진을 찍은 사람을 적는다")
    const contrast = await hero.locator(".shade").evaluate((node) => getComputedStyle(node).backgroundImage).catch(() => "")
    check(contrast.includes("gradient"), "사진 아래쪽에 글자를 받치는 그늘이 있다")

    // 끌어서 넘긴다
    const box = await hero.boundingBox()
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.4)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.42, { steps: 6 })
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.42, { steps: 6 })
    await page.mouse.up()
    await settle(page, 600)
    check((await by.innerText().catch(() => "")) === "밤산책", "끌면 다음 사진으로 넘어가고 찍은 사람도 바뀐다")
    const selectedTab = async () => (await page.locator(".bb .place-view .card-tabs [aria-selected=true]").first().innerText().catch(() => "")).trim()
    check(!(await selectedTab()).startsWith("사진·후기"), "끌고 놓은 것은 누른 것이 아니다")
    if (kind === "desktop") {
      await hero.locator(".media-nav.next").click()
      await settle(page, 400)
      check((await by.innerText().catch(() => "")) === "은하수 사냥꾼", "PC는 화살표로 넘긴다")
    }

    // 목록 줄의 사진 표시. 요약은 보이는 명소를 모아 한 번에 묻는다. 사진 자체는 목록에 넣지 않는다
    const rows = page.locator(".bb .side .rows .row")
    const thumbRow = rows.filter({ hasText: "강릉 안반데기" }).first()
    await thumbRow.locator(".photo-mark").waitFor({ timeout: 10_000 }).catch(() => {})
    check((await thumbRow.locator(".photo-mark").innerText().catch(() => "")).trim() === "3", "사진이 있는 명소는 이름 옆에 사진 수를 작게 적는다")
    check((await thumbRow.locator("img").count()) === 0, "목록 줄에는 사진을 넣지 않는다")
    check((await thumbRow.locator(".row-rank.row-slot").innerText().catch(() => "")).trim().length > 0, "사진이 있는 줄도 왼쪽은 순위 번호다")
    const plainRow = rows.filter({ hasText: "고성 미시령 옛길" }).first()
    check((await plainRow.locator(".photo-mark").count()) === 0 && (await plainRow.locator(".row-rank").count()) === 1, "사진이 없는 곳은 표시 없이 순위 번호다")
    const nameX = async (row) => row.locator(".row-name").evaluate((node) => Math.round(node.getBoundingClientRect().left))
    const selectedRow = page.locator('.bb .side .rows .row[aria-current="true"]').first()
    const [xThumb, xPlain, xSelected] = await Promise.all([nameX(thumbRow), nameX(plainRow), nameX(selectedRow)])
    check(xThumb === xPlain && xPlain === xSelected, `사진 표시가 있든 없든, 고른 줄이든 이름이 같은 자리에서 시작한다 (${xThumb}, ${xPlain}, ${xSelected})`)
    // 고른 줄은 왼쪽 막대 하나로 표시한다. 칸에 테두리를 또 두르면 막대와 붙어 겹쳐 보인다
    const slotLook = await selectedRow.evaluate((row) => {
      const slot = row.querySelector(".row-slot")
      return { shadow: getComputedStyle(slot).boxShadow, gap: Math.round(slot.getBoundingClientRect().left - row.getBoundingClientRect().left) }
    })
    check(slotLook.shadow === "none", `고른 줄의 칸에는 테두리를 두르지 않는다 (${slotLook.shadow})`)
    check(slotLook.gap >= 8, `고른 줄의 막대와 칸 사이가 떨어져 있다 (${slotLook.gap}px)`)
    // 둘 다 주의 사항이 없는 줄이다
    const [thumbH, plainH] = await Promise.all([thumbRow, plainRow].map((row) => row.evaluate((node) => node.getBoundingClientRect().height)))
    check(thumbH <= plainH + 4, `사진 표시가 줄 높이를 늘리지 않는다 (${thumbH} / ${plainH})`)
    const firstQuery = reports.server.summaryQueries[0] ?? []
    check(firstQuery.length > 3 && firstQuery.includes(1) && firstQuery.includes(2), `보이는 명소를 모아 한 번에 묻는다 (${reports.server.summaryQueries.length}번, 첫 번에 ${firstQuery.length}곳)`)

    // 맨 위 사진을 누르면 사진·후기 탭
    await hero.locator(".hero-photos").click({ position: { x: box.width * 0.5, y: box.height * 0.3 } })
    await page
      .waitForFunction(() => document.querySelector(".bb .place-view .card-tabs [aria-selected=true]")?.textContent?.includes("사진·후기"), null, { timeout: 5_000 })
      .catch(() => {})
    check((await selectedTab()).startsWith("사진·후기"), "맨 위 사진을 누르면 사진·후기 탭이 열린다")
    check((await selectedTab()) === "사진·후기", `탭 이름에는 숫자를 붙이지 않는다 (${await selectedTab()})`)
    const cells = page.locator(".bb .place-view .photo-grid .photo-cell")
    await cells.first().waitFor({ timeout: 10_000 }).catch(() => {})
    check((await cells.count()) === 9, `사진 격자는 아홉 칸까지다 (${await cells.count()})`)
    check((await cells.nth(8).locator(".photo-more").innerText().catch(() => "")).trim() === "+3", "마지막 칸에 남은 사진 수를 적는다")
    const columns = await page.locator(".bb .place-view .photo-grid").evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").length).catch(() => 0)
    check(columns === 3, "격자는 3열이다")
    check((await page.locator(".bb .place-view .place-photos .review").count()) === 4, "격자 아래에 후기 목록이 있다")
    const listThumb = await page.locator(".bb .place-view .place-photos .review .report-thumb").first().boundingBox()
    check(listThumb && listThumb.height <= 70, `후기 목록의 사진은 작은 줄이다 (${listThumb?.height})`)
    check(await page.locator(".bb .place-view .place-photos").getByRole("button", { name: "후기 남기기" }).isVisible().catch(() => false), "후기 남기기가 있다")
    check((await page.locator(".bb .place-view .review-card").count()) === 0, "탭에 후기가 있으니 아래의 후기 카드는 두지 않는다")

    // 격자에서 큰 사진을 열어 다른 후기의 사진으로 넘긴다
    await cells.nth(1).click()
    const sheet = page.locator(".bb .sheet")
    await sheet.locator(".media-view").waitFor({ timeout: 5_000 })
    check((await sheet.locator(".media-count").innerText()).trim() === "2 / 12", "누른 사진부터 이 장소의 사진 사이를 넘긴다")
    await page.keyboard.press("ArrowRight")
    await settle(page, 400)
    check((await sheet.locator(".media-count").innerText()).trim() === "3 / 12", "다음 사진으로 넘긴다")
    check((await sheet.locator("figcaption").innerText()).includes("밤산책"), "다른 후기의 사진으로 넘어가면 그 사람의 것으로 적는다")
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0 && page.url().startsWith(BASE), "뒤로 가기는 큰 사진만 닫는다")
    check((await selectedTab()).startsWith("사진·후기"), "닫으면 사진·후기 탭에 그대로 있다")
    await cells.nth(8).click()
    await sheet.locator(".media-view").waitFor({ timeout: 5_000 })
    check((await sheet.locator(".media-count").innerText()).trim() === "9 / 12", "남은 수 칸을 누르면 그 사진부터 열린다")
    await page.keyboard.press("ArrowRight")
    await settle(page, 400)
    check((await sheet.locator(".media-count").innerText()).trim() === "10 / 12", "격자에 없는 사진으로 이어 넘긴다")
    await page.goBack()
    await settle(page, 600)

    // 밤을 바꿔도 탭과 받은 요약은 그대로다
    const asked = reports.server.summaryQueries.length
    await page.locator(PLACE).locator("button").nth(1).click()
    await settle(page, 1500)
    check((await selectedTab()).startsWith("사진·후기"), "밤을 바꿔도 고른 탭이 남는다")
    const again = reports.server.summaryQueries.slice(asked).flat()
    check(!again.includes(1) && !again.includes(2), `받은 명소의 요약은 다시 묻지 않는다 (${again.join(",")})`)
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 장소 화면의 사진·후기 탭에서도 내 후기를 고치고 지운다. 내 후기에만 수정과 삭제가 있고 남의 후기에는 없다.
   * 수정은 그 후기의 밤으로 후기 시트를 열고, 삭제는 한 번 더 물은 뒤 지워 탭에서 빠진다.
   */
  async placeReviewActions(browser, kind) {
    const tonight = tapeTonight()
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      nickname: "별지기",
      seed: [{ nickname: "지나가는 사람", nightDate: addDays(tonight, -2), outcome: "CLEAR" }],
      own: [{ nightDate: addDays(tonight, -1), outcome: "PARTLY", text: "내 후기예요" }],
    })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
      },
    })
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    await page.locator(".bb .place-view .card-tabs [role=tab]", { hasText: "사진·후기" }).click({ timeout: 15_000 })
    const list = page.locator(".bb .place-view .place-photos .review")
    await list.first().waitFor({ timeout: 10_000 }).catch(() => {})
    check((await list.count()) === 2, `사진·후기 탭에 후기 두 개가 있다 (${await list.count()})`)
    const mine = list.filter({ hasText: "내 후기예요" })
    const corner = await mine.evaluate((node) => {
      const box = node.getBoundingClientRect()
      const name = node.querySelector(".review-name").getBoundingClientRect()
      const edit = [...node.querySelectorAll("button")].find((button) => button.textContent.trim() === "삭제").getBoundingClientRect()
      return { top: edit.top - box.top, nameTop: name.top - box.top, rightGap: box.right - edit.right }
    })
    check(corner.top < 40 && Math.abs(corner.top - corner.nameTop) < 20 && corner.rightGap < 16, `수정과 삭제는 닉네임 줄의 오른쪽 구석에 있다 ${JSON.stringify(corner)}`)
    const other = list.filter({ hasText: "지나가는 사람" })
    check((await mine.getByRole("button", { name: "수정", exact: true }).count()) === 1, "내 후기에는 수정이 있다")
    check((await mine.getByRole("button", { name: "삭제", exact: true }).count()) === 1, "내 후기에는 삭제가 있다")
    check((await other.getByRole("button", { name: "수정", exact: true }).count()) === 0, "남의 후기에는 수정이 없다")
    check((await other.getByRole("button", { name: "삭제", exact: true }).count()) === 0, "남의 후기에는 삭제가 없다")

    await mine.getByRole("button", { name: "수정", exact: true }).click()
    const sheet = page.locator(".bb .sheet")
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 5_000 }).catch(() => {})
    check((await sheet.getByRole("button", { name: "수정하기" }).count()) === 1, "수정을 누르면 후기 시트가 수정하기로 열린다")
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0, "후기 시트는 뒤로 가기로 닫힌다")

    await mine.getByRole("button", { name: "삭제", exact: true }).click()
    check(reports.server.deletes.length === 0, "삭제를 한 번 누르면 아직 지우지 않는다")
    await mine.getByRole("button", { name: "삭제", exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .place-view .place-photos .review").length === 1, null, { timeout: 5_000 }).catch(() => {})
    check(reports.server.deletes.length === 1 && (await list.count()) === 1, "지우면 사진·후기 탭에서 빠진다")
    check((await page.locator(".bb .place-view .place-photos").innerText()).includes("지나가는 사람"), "남의 후기는 그대로 남는다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 명소 바로 옆(300m 안)에 남긴 내 좌표 후기. 명소의 후기 목록에 들지만 서버가 `mine`에는 주지 않는다.
   * 그래도 내 후기로 보여 수정과 삭제가 있고, 남의 것에는 없다. 고치고 지우는 것은 후기 ID로 하고(`PUT`, `DELETE /reports/{id}`),
   * 명소 후기 주소로는 가지 않는다(가면 진짜 명소 후기가 새로 생긴다). 명소 후기는 그대로 명소 주소로 고친다.
   * 위치 공개를 끄면 그 명소의 후기에서 빠진다.
   */
  async adjacentReviewActions(browser, kind) {
    const tonight = tapeTonight()
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      nickname: "별지기",
      own: [{ nightDate: addDays(tonight, -3), outcome: "CLEAR", text: "명소 후기예요" }],
      adjacent: [
        { mine: true, nightDate: addDays(tonight, -1), outcome: "PARTLY", text: "바로 옆 내 후기", latitude: 37.6, longitude: 128.7 },
        { mine: true, nightDate: addDays(tonight, -4), outcome: "CLOUDED", text: "곧 숨길 후기", latitude: 37.6, longitude: 128.7 },
        { nickname: "옆자리 사람", memberId: 9, nightDate: addDays(tonight, -2), outcome: "CLEAR", latitude: 37.6, longitude: 128.7 },
      ],
    })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await reports.setup(context)
      },
    })
    await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
    await page.locator(".bb .place-view .card-tabs [role=tab]", { hasText: "사진·후기" }).click({ timeout: 15_000 })
    const list = page.locator(".bb .place-view .place-photos .review")
    await list.first().waitFor({ timeout: 10_000 }).catch(() => {})
    check((await list.count()) === 4, `사진·후기 탭에 후기 네 개가 있다 (${await list.count()})`)
    // 남의 눈에 보이는 후기의 글은 사진이 있을 때만 오므로 글이 아니라 밤의 순서(어젯밤, -2, -3, -4)로 찾는다
    const adjacent = list.nth(0)
    const other = list.nth(1)
    const spotReview = list.nth(2)
    const hiding = list.nth(3)
    const button = (item, name) => item.getByRole("button", { name, exact: true })
    check((await button(adjacent, "수정").count()) === 1 && (await button(adjacent, "삭제").count()) === 1, "명소 바로 옆의 내 후기에는 수정과 삭제가 있다")
    check((await button(other, "수정").count()) === 0 && (await button(other, "삭제").count()) === 0, "명소 바로 옆의 남의 후기에는 수정도 삭제도 없다")
    check((await button(spotReview, "수정").count()) === 1, "명소 후기에는 수정이 그대로 있다")

    // 명소 바로 옆의 후기는 좌표 후기 시트로 고치고 후기 ID로 보낸다
    const sheet = page.locator(".bb .sheet")
    await button(adjacent, "수정").click()
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 10_000 }).catch(() => {})
    const publicSwitch = sheet.getByRole("switch", { name: "정확한 위치 공개" })
    check((await publicSwitch.count()) === 1 && (await publicSwitch.isChecked()), "좌표 후기 시트가 열리고 위치 공개가 켜져 있다")
    check((await sheet.getByRole("button", { name: "그럭저럭 보였어요" }).getAttribute("aria-pressed")) === "true", "그 후기의 고른 것으로 채운다")
    await sheet.getByRole("button", { name: "잘 보였어요" }).click()
    await sheet.getByRole("button", { name: "수정하기" }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 10_000 }).catch(() => {})
    check(reports.server.updates.length === 1 && reports.server.updates[0].outcome === "CLEAR", `후기 ID로 고쳐 보낸다 ${JSON.stringify(reports.server.updates)}`)
    check(reports.server.puts.length === 0, "명소 후기 주소로는 보내지 않는다")
    await page.waitForFunction(() => document.querySelector(".bb .place-view .place-photos .review")?.textContent?.includes("잘 보였어요"), null, { timeout: 5_000 }).catch(() => {})
    check((await adjacent.innerText()).includes("잘 보였어요"), "고친 뒤 목록이 새 값을 보인다")

    // 명소 후기는 그대로 명소 주소로 고친다
    await button(spotReview, "수정").click()
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 10_000 }).catch(() => {})
    check((await sheet.getByRole("switch", { name: "정확한 위치 공개" }).count()) === 0, "명소 후기 시트에는 위치 공개가 없다")
    await sheet.getByRole("button", { name: "그럭저럭 보였어요" }).click()
    await sheet.getByRole("button", { name: "수정하기" }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 10_000 }).catch(() => {})
    check(reports.server.puts.length === 1 && reports.server.updates.length === 1, `명소 후기는 명소 주소로 고친다 (puts ${reports.server.puts.length}, updates ${reports.server.updates.length})`)

    // 위치 공개를 끄면 그 명소의 후기에서 빠진다
    await button(hiding, "수정").click()
    await sheet.getByText("언제 다녀왔나요?").waitFor({ timeout: 10_000 }).catch(() => {})
    await sheet.getByRole("switch", { name: "정확한 위치 공개" }).uncheck()
    await sheet.getByRole("button", { name: "수정하기" }).click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .place-view .place-photos .review").length === 3, null, { timeout: 10_000 }).catch(() => {})
    check((await list.count()) === 3 && (await page.locator(".bb .place-view .place-photos").getByText("구름에 가렸어요").count()) === 0, "위치 공개를 끄면 명소의 후기에서 빠진다")

    // 후기 화면의 이 장소 목록에서도 같다
    await page.locator(".bb .place-view .place-photos").getByRole("button", { name: "모든 후기" }).click()
    await page.locator(".bb .reviews .review").first().waitFor({ timeout: 10_000 }).catch(() => {})
    const inScreen = page.locator(".bb .reviews .review").first()
    check((await button(inScreen, "수정").count()) === 1 && (await button(inScreen, "삭제").count()) === 1, "후기 화면에서도 바로 옆의 내 후기에 수정과 삭제가 있다")
    check((await button(page.locator(".bb .reviews .review", { hasText: "옆자리 사람" }).first(), "수정").count()) === 0, "후기 화면에서도 남의 후기에는 수정이 없다")
    await page.goBack()
    await settle(page, 600)

    // 삭제는 한 번 더 물은 뒤 후기 ID로 지우고 목록에서 빠진다
    await button(adjacent, "삭제").click()
    check(reports.server.removals.length === 0, "삭제를 한 번 누르면 아직 지우지 않는다")
    await button(adjacent, "삭제").click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .place-view .place-photos .review").length === 2, null, { timeout: 10_000 }).catch(() => {})
    check(reports.server.removals.length === 1 && reports.server.deletes.length === 0, `후기 ID로 지우고 명소 후기 주소로는 지우지 않는다 (removals ${reports.server.removals.length}, deletes ${reports.server.deletes.length})`)
    check((await list.count()) === 2 && (await list.nth(1).innerText()).includes("그럭저럭 보였어요"), "지우면 목록에서 빠지고 명소 후기는 남는다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 후기 탭의 사진 줄. 넓은 화면에서 사진 줄이 칸 폭을 넘어 두 번째 사진이 잘려 보이던 것을 막는다.
   * 한 장은 칸 폭 하나, 두 장은 2열, 세 장은 3열이고, 어느 사진도 목록 칸의 오른쪽 끝을 넘지 않는다.
   * 네 장부터는 줄을 바꾸지 않고 한 줄로 둔 채 옆으로 넘긴다. 마우스로 보는 화면에는 넘김 단추가 뜨고, 누르면 줄이 넘어간다.
   */
  async feedPhotoFit(browser, kind) {
    const tonight = tapeTonight()
    const photo = (mediaId) => ({
      mediaId,
      kind: "PHOTO",
      url: `https://img.fake-r2.test/seed/${mediaId}.jpg`,
      thumbUrl: `https://img.fake-r2.test/seed/${mediaId}-s.jpg`,
      contentType: "image/jpeg",
      width: 3000,
      height: 2000,
      durationSeconds: null,
      shot: null,
      gear: null,
      hidden: false,
    })
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      seedImage: STAR_PHOTO,
      placed: [
        { nickname: "한 장", nightDate: addDays(tonight, -1), outcome: "CLEAR", spotId: 8, spotTitle: "고성 미시령 옛길", media: [photo(9201)] },
        { nickname: "두 장", nightDate: addDays(tonight, -2), outcome: "CLEAR", spotId: 2, spotTitle: "평창 육백마지기", media: [photo(9202), photo(9203)] },
        { nickname: "세 장", nightDate: addDays(tonight, -3), outcome: "CLEAR", spotId: 8, spotTitle: "고성 미시령 옛길", media: [photo(9204), photo(9205), photo(9206)] },
        { nickname: "여섯 장", nightDate: addDays(tonight, -4), outcome: "CLEAR", spotId: 2, spotTitle: "평창 육백마지기", media: [9207, 9208, 9209, 9210, 9211, 9212].map(photo) },
      ],
    })
    const { context, page, errors } = await open(browser, kind, { setup: (context) => reports.setup(context) })
    await page.getByRole("tab", { name: "후기", exact: true }).click({ timeout: 15_000 })
    const feed = page.locator(".bb .feed")
    await page.waitForFunction(() => document.querySelectorAll(".bb .feed .review").length >= 4, null, { timeout: 10_000 }).catch(() => {})
    const measure = async (nickname) => {
      const item = feed.locator(".review", { hasText: nickname })
      await item.scrollIntoViewIfNeeded().catch(() => {})
      return item.evaluate((node) => {
        const box = node.getBoundingClientRect()
        const tiles = [...node.querySelectorAll(".report-thumb")].map((tile) => tile.getBoundingClientRect())
        return {
          right: box.right,
          tiles: tiles.map((tile) => ({ left: Math.round(tile.left), right: Math.round(tile.right), top: Math.round(tile.top), width: Math.round(tile.width), height: Math.round(tile.height) })),
        }
      })
    }
    for (const [nickname, count] of [["한 장", 1], ["두 장", 2], ["세 장", 3]]) {
      const { right, tiles } = await measure(nickname)
      check(tiles.length === count, `${nickname}: 사진이 ${count}장이다`)
      if (kind === "desktop") {
        check(tiles.every((tile) => tile.right <= Math.ceil(right)), `${nickname}: 어느 사진도 칸의 오른쪽 끝을 넘지 않는다 (${JSON.stringify(tiles.map((tile) => tile.right))} / ${Math.round(right)})`)
        check(new Set(tiles.map((tile) => tile.top)).size === 1, `${nickname}: 사진이 한 줄에 놓인다`)
        if (count === 1) check(tiles[0].height <= 360, `${nickname}: 한 장은 너무 길어지지 않는다 (${tiles[0].height}px)`)
        if (count > 1) check(tiles.every((tile) => Math.abs(tile.width - tile.height) <= 1), `${nickname}: 두 장 이상은 정사각이다 (${tiles[0].width}x${tiles[0].height})`)
        check((await feed.locator(".review", { hasText: nickname }).locator(".report-media-step").count()) === 0, `${nickname}: 다 보이는 줄에는 넘김 단추가 없다`)
      } else {
        check(tiles[0].left >= 0 && tiles[0].right <= 400, `${nickname}: 좁은 화면의 첫 사진은 화면 안에서 시작한다`)
      }
    }

    // 여섯 장은 줄을 바꾸지 않고 옆으로 넘긴다
    const many = feed.locator(".review", { hasText: "여섯 장" })
    const { tiles: manyTiles } = await measure("여섯 장")
    check(manyTiles.length === 6 && new Set(manyTiles.map((tile) => tile.top)).size === 1, `여섯 장도 한 줄에 놓인다 (${JSON.stringify(manyTiles.map((tile) => tile.top))})`)
    const row = many.locator(".report-media")
    const overflow = await row.evaluate((node) => node.scrollWidth > node.clientWidth + 1)
    check(overflow, "여섯 장은 칸을 넘쳐 옆으로 넘긴다")
    if (kind === "desktop") {
      const feedWidth = (await feed.boundingBox())?.width ?? 0
      check(feedWidth > 600, `넓은 화면의 후기 칸은 넉넉하다 (${Math.round(feedWidth)}px)`)
      const next = many.getByRole("button", { name: "다음 사진" })
      const back = many.getByRole("button", { name: "이전 사진" })
      check((await next.isVisible().catch(() => false)) && (await back.count()) === 0, "처음에는 다음 단추만 뜬다")
      await next.click()
      await page.waitForFunction((node) => node.scrollLeft > 0, await row.elementHandle(), { timeout: 3_000 }).catch(() => {})
      check((await row.evaluate((node) => node.scrollLeft)) > 0, "다음 단추를 누르면 줄이 넘어간다")
      await back.waitFor({ state: "visible", timeout: 3_000 }).catch(() => {})
      check(await back.isVisible().catch(() => false), "넘긴 뒤에는 이전 단추도 뜬다")
    } else {
      check((await many.locator(".report-media-step").first().isVisible().catch(() => false)) === false, "손가락으로 보는 화면에는 넘김 단추가 없다")
    }
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 사진이 없는 명소는 맨 위가 지금의 그림이고, 사진·후기 탭은 첫 사진을 부탁한다. 요약을 받지 못해도 화면은 그대로다 */
  async photoFirstEmpty(browser, kind) {
    const failing = fakeReports({ now: tapeNow, origin: BASE, failSummary: true })
    const { context, page, errors } = await open(browser, kind, { setup: (context) => failing.setup(context) })
    await page.waitForFunction(() => document.querySelectorAll(".bb .side .rows .row").length > 2, null, { timeout: 15_000 }).catch(() => {})
    await settle(page, 1500)
    check(failing.server.summaryQueries.length > 0, "요약을 물었다")
    const hero = page.locator(".bb .place-view .tonight .sky")
    check((await hero.locator(".hero-photos").count()) === 0 && (await hero.locator(".photo").count()) === 1, "요약을 받지 못하면 맨 위는 지금의 그림이나 사진 그대로다")
    check((await page.locator(".bb .side .rows .photo-mark").count()) === 0 && (await page.locator(".bb .side .rows .row-rank").count()) > 2, "목록은 순위 번호 그대로다")
    const tab = page.locator(".bb .place-view .card-tabs [role=tab]", { hasText: "사진·후기" })
    await tab.click({ timeout: 5_000 }).catch(() => {})
    const empty = page.locator(".bb .place-view .place-photos")
    await empty.waitFor({ timeout: 10_000 }).catch(() => {})
    check((await empty.innerText().catch(() => "")).includes("첫 사진을 올려 주세요"), "사진도 후기도 없으면 첫 사진을 부탁한다")
    check((await page.locator(".bb .place-view .review-card").count()) === 0, "빈 탭 아래에 첫 후기를 부탁하는 카드를 또 두지 않는다")
    const centered = await empty.evaluate((node) => {
      const button = [...node.querySelectorAll("button")].find((item) => item.textContent.includes("후기 남기기"))
      if (!button) return null
      const outer = node.getBoundingClientRect()
      const inner = button.getBoundingClientRect()
      return Math.abs(inner.left - outer.left - (outer.right - inner.right))
    })
    check(centered !== null && centered <= 2, `빈 탭의 후기 남기기는 가운데에 있다 (${centered})`)
    await empty.getByRole("button", { name: "후기 남기기" }).click({ timeout: 5_000 }).catch(() => {})
    await page.locator(".bb .sheet").waitFor({ timeout: 5_000 }).catch(() => {})
    check((await page.locator(".bb .sheet").innerText().catch(() => "")).includes("로그인"), "후기 남기기는 로그인하지 않았으면 로그인 창을 연다")
    const real = errors.filter((text) => !/status of 500/.test(text))
    check(real.length === 0, `요약이 실패해도 다른 콘솔 오류가 없다 ${real.join(" / ")}`)
    await context.close()
  },

  /**
   * 지도에서 명소를 하늘의 세 단계(국내 순위)와 태그로 걸러 본다. 단계와 태그는 녹화본에 없어서 밤 추천 응답에 넣어 준다(세 곳마다
   * 상위 20%·사진·바다, 상위 20~40%·바다·데이트, 그 밖·태그 없음). 고른 것은 새로 열어도 남는다.
   * 목록 줄에는 그 장소의 국내 순위가, 장소 화면에는 태그가 보인다
   */
  async mapFilter(browser, kind) {
    const cors = { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" }
    const GRADES = ["DARKEST", "DARKER", "OTHER"]
    const RANKS = [7, 29, 63]
    const TAGS = [["PHOTO", "SEA"], ["SEA", "DATE"], undefined]
    let counts = null
    const setup = (context) =>
      context.route(/\/api\/v1\/recommendations\/(tonight|nights\/\d{4}-\d{2}-\d{2})/, async (route) => {
        const body = await tape.json(route)
        const places = body?.data?.places ?? []
        places.forEach((place, index) => {
          place.skyGrade = GRADES[index % 3]
          place.skyRank = RANKS[index % 3]
          // 셋째 곳은 태그를 주지 않는 예전 서버처럼 필드를 뺀다
          if (TAGS[index % 3]) place.tags = TAGS[index % 3]
          else delete place.tags
        })
        if (new URL(route.request().url()).pathname.endsWith("/tonight")) {
          counts = { all: places.length, clear: places.filter((_, i) => i % 3 === 0).length, sea: places.filter((_, i) => i % 3 !== 2).length }
        }
        await route.fulfill({ json: body, headers: cors })
      })
    const { context, page, errors } = await open(browser, kind, { setup })
    await page.waitForFunction(() => document.querySelectorAll(".bb .side .rows .row").length > 2, null, { timeout: 15_000 }).catch(() => {})
    const firstRow = await page.locator(".bb .side .rows .row .row-sub").first().innerText().catch(() => "")
    check(firstRow.includes("어두운 하늘 상위 7%"), `목록 줄에 그 장소의 국내 순위가 보인다: ${firstRow.replace(/\s+/g, " ")}`)
    const heroSub = await page.locator(".bb .tonight .sky-text .sub").first().innerText().catch(() => "")
    check(heroSub.includes("사진 명소") && heroSub.includes("바다"), `장소 화면에 명소의 태그가 보인다: ${heroSub}`)

    const showMap = async () => {
      if (kind === "mobile") await page.getByRole("tab", { name: "지도" }).click()
      await page.waitForSelector(".bb .pin", { timeout: 60_000 })
      await settle(page, 1500)
    }
    const pins = () => page.locator(".bb .pin[data-level]").count()
    const chip = (name) => page.locator(".bb .map-filter-panel button", { hasText: name }).first()
    await showMap()
    check(counts !== null && (await pins()) === counts.all, `처음에는 모든 명소가 지도에 있다 (${await pins()}/${counts?.all})`)

    await page.getByRole("button", { name: "명소 걸러 보기" }).click()
    const tagChips = await page.locator('.bb .map-filter-panel [role=group][aria-label="태그"] button').allInnerTexts()
    check(tagChips.join(",") === "데이트,사진 명소,바다", `태그 버튼은 명소에 붙은 태그만 나온다: ${tagChips.join(",")}`)
    await chip("국내 상위 20%").click()
    await settle(page, 800)
    check((await pins()) === counts.clear, `국내 상위 20%의 어두운 하늘만 남는다 (${await pins()}/${counts.clear})`)
    await chip("국내 상위 20%").click()
    await chip("바다").click()
    await settle(page, 800)
    check((await pins()) === counts.sea, `태그를 고르면 그 태그가 있는 곳만 남는다 (${await pins()}/${counts.sea})`)
    await chip("국내 상위 20%").click()
    await settle(page, 800)
    check((await pins()) === counts.clear, `단계와 태그를 함께 고르면 둘 다 맞는 곳만 남는다 (${await pins()}/${counts.clear})`)

    await page.reload({ waitUntil: "domcontentloaded" })
    await page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
    await showMap()
    const toggle = page.getByRole("button", { name: "명소 걸러 보기" })
    check((await toggle.getAttribute("data-active")) === "true" && (await toggle.innerText()).trim() === "2", "새로 열어도 고른 것이 남아 있다")
    check((await pins()) === counts.clear, `새로 열어도 지도는 걸러진 그대로다 (${await pins()}/${counts.clear})`)
    await toggle.click()
    await chip("국내 상위 20%").click()
    await chip("바다").click()
    await settle(page, 800)
    check((await pins()) === counts.all && (await toggle.getAttribute("data-active")) === null, "모두 풀면 모든 명소가 다시 보인다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 목록 줄의 국내 순위는 단계의 경계(20%, 40%)가 아니라 장소의 실제 순위다. 그 줄을 눌러 띄운 장소 카드의 하늘 칸과 같은
   * 숫자가 나와야 한다. 녹화본에는 순위가 없어서 밤 추천 응답에 넣고, 하늘 칸이 순위를 말하도록 달과 불빛 주의는 뺀다.
   * 상위 40% 밖의 곳은 줄에 순위를 적지 않는다
   */
  async rowRank(browser, kind) {
    const cors = { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" }
    const GRADES = ["DARKEST", "DARKER", "OTHER"]
    const RANKS = [3, 29, 57]
    let ranked = null
    const setup = (context) =>
      context.route(/\/api\/v1\/recommendations\/(tonight|nights\/\d{4}-\d{2}-\d{2})/, async (route) => {
        const body = await tape.json(route)
        const places = body?.data?.places ?? []
        places.forEach((place, index) => {
          place.skyGrade = GRADES[index % 3]
          place.skyRank = RANKS[index % 3]
          place.notes = (place.notes ?? []).filter((note) => note !== "BRIGHT_MOON" && note !== "LIGHTS_IN_VIEW")
        })
        if (new URL(route.request().url()).pathname.endsWith("/tonight")) ranked = places.slice(0, 3).map((place) => place.name)
        await route.fulfill({ json: body, headers: cors })
      })
    const { context, page, errors } = await open(browser, kind, { setup })
    await page.waitForFunction(() => document.querySelectorAll(".bb .side .rows .row").length > 2, null, { timeout: 15_000 }).catch(() => {})
    check(ranked !== null && ranked.length === 3, "밤 추천에 순위를 넣었다")
    const row = (name) => page.locator(".bb .side .rows .row", { has: page.locator(".row-name", { hasText: name }) }).first()

    const darker = ranked[1]
    const sub = await row(darker).locator(".row-sub").innerText().catch(() => "")
    check(sub.includes("어두운 하늘 상위 29%"), `목록 줄은 구간 이름이 아니라 그 장소의 순위를 적는다: ${sub.replace(/\s+/g, " ")}`)
    const other = await row(ranked[2]).locator(".row-sub").innerText().catch(() => "")
    check(!other.includes("어두운 하늘 상위"), `상위 40% 밖의 곳은 순위를 적지 않는다: ${other.replace(/\s+/g, " ")}`)

    await row(darker).click()
    await waitHero(page, darker)
    const skyCell = page.locator(".bb .tonight .quick li", { hasText: "국내 상위" }).first()
    await skyCell.waitFor({ timeout: 10_000 }).catch(() => {})
    const cardText = (await skyCell.innerText().catch(() => "")).replace(/\s+/g, " ")
    const rowNumber = sub.match(/상위 (\d+)%/)?.[1]
    const cardNumber = cardText.match(/국내 상위 (\d+)%/)?.[1]
    check(rowNumber !== undefined && rowNumber === cardNumber, `목록 줄과 장소 카드가 같은 순위를 말한다 (줄 ${rowNumber}, 카드 ${cardNumber})`)
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 장소 카드의 이슬 주의 칸과, 아래쪽 불빛이 직접 보인다고 말하는 하늘 칸은 누르면 할 일 한 줄을 펼치고 다시 누르면 접는다.
   * 녹화본의 첫 장소에 이슬과 불빛 주의를 넣고(하늘 칸이 불빛을 말하도록 달 주의는 뺀다) 펼친 칸이 카드 밖으로 넘치지 않는지도 본다
   */
  async factTips(browser, kind) {
    const cors = { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" }
    const setup = (context) =>
      context.route(/\/api\/v1\/recommendations\/(tonight|nights\/\d{4}-\d{2}-\d{2})/, async (route) => {
        const body = await tape.json(route)
        const first = body?.data?.places?.[0]
        if (first) {
          const kept = (first.notes ?? []).filter((note) => note !== "BRIGHT_MOON" && note !== "DEW" && note !== "LIGHTS_IN_VIEW")
          first.notes = [...kept, "DEW", "LIGHTS_IN_VIEW"]
        }
        await route.fulfill({ json: body, headers: cors })
      })
    const { context, page, errors } = await open(browser, kind, { setup })
    const quick = page.locator(".bb .tonight .quick").first()
    await quick.waitFor({ timeout: 10_000 })
    const cases = [
      { name: "이슬 주의", tip: "렌즈와 안경에 이슬이 맺혀요. 닦을 천을 챙기세요." },
      { name: "불빛이 직접 보여요", tip: "불빛이 보이는 쪽을 등지고 보세요." },
    ]
    for (const { name, tip } of cases) {
      const cell = quick.locator("li.tap.more", { hasText: name }).first()
      const button = cell.locator("button")
      check((await button.count()) === 1, `${name} 칸은 누르는 칸이다`)
      check((await button.getAttribute("aria-expanded").catch(() => null)) === "false", `${name} 칸은 처음에 접혀 있다`)
      check(!(await cell.innerText().catch(() => "")).includes(tip), `${name} 칸의 할 일은 처음에 보이지 않는다`)
      await button.click()
      await settle(page, 300)
      check((await button.getAttribute("aria-expanded").catch(() => null)) === "true", `${name} 칸을 누르면 펼쳐진다`)
      check((await cell.innerText().catch(() => "")).includes(tip), `${name} 칸을 누르면 할 일 한 줄이 보인다: ${tip}`)
      const overflow = await cell.evaluate((node) => {
        const box = node.getBoundingClientRect()
        const card = node.closest(".quick").getBoundingClientRect()
        return box.right - card.right > 1 || node.scrollWidth > node.clientWidth + 1
      })
      check(!overflow, `펼친 ${name} 칸이 카드 밖으로 넘치지 않는다`)
      await button.click()
      await settle(page, 300)
      check((await button.getAttribute("aria-expanded").catch(() => null)) === "false" && !(await cell.innerText()).includes(tip), `${name} 칸을 다시 누르면 접힌다`)
    }
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 후기 탭. 전국에서 최근에 올라온 후기를 올라온 순서대로 보여 준다. 닉네임 옆에 달이 붙고, 사진을 누르면 큰 사진이 열려
   * 다음 사진으로 넘긴다. 아래로 내리면 다음 쪽을 받는다. 후기가 남은 명소를 누르면 그 장소 화면이 열리고, 뒤로 가면 후기 탭의
   * 그 자리로, 한 번 더 뒤로 가면 그 전에 보던 탭으로 돌아오며 사이트를 떠나지 않는다.
   */
  async reviewFeed(browser, kind) {
    const tonight = tapeTonight()
    const photo = (mediaId) => ({
      mediaId,
      kind: "PHOTO",
      url: `https://img.fake-r2.test/seed/${mediaId}.jpg`,
      thumbUrl: `https://img.fake-r2.test/seed/${mediaId}-s.jpg`,
      contentType: "image/jpeg",
      width: 3000,
      height: 2000,
      durationSeconds: null,
      shot: null,
      gear: null,
      hidden: false,
    })
    const filler = Array.from({ length: 21 }, (_, index) => ({
      nickname: `나그네${index + 1}`,
      nightDate: addDays(tonight, -5 - index),
      outcome: "PARTLY",
      areaName: "평창군 대관령면",
    }))
    const reports = fakeReports({
      now: tapeNow,
      origin: BASE,
      seedImage: STAR_PHOTO,
      placed: [
        { nickname: "은하수 사냥꾼", memberId: 21, moon: "GIBBOUS", nightDate: addDays(tonight, -1), outcome: "CLEAR", spotId: 8, spotTitle: "고성 미시령 옛길", text: "은하수가 머리 위로 지나갔어요", media: [photo(9101), photo(9102)] },
        { nickname: "산마루", memberId: 23, moon: "HALF", nightDate: addDays(tonight, -1), outcome: "CLEAR", spotId: 2, spotTitle: "평창 육백마지기", media: [photo(9103)] },
        { nickname: "밤산책", memberId: 22, moon: "CRESCENT", nightDate: addDays(tonight, -2), outcome: "CLOUDED", areaName: "강릉시 왕산면", latitude: 37.65, longitude: 128.7, locationPublic: true },
        { nickname: "조용한 사람", nightDate: addDays(tonight, -3), outcome: "PARTLY", areaName: "인제군 기린면" },
        ...filler,
      ],
    })
    const { context, page, errors } = await open(browser, kind, { setup: (context) => reports.setup(context) })
    const placeText = async () => (await placeViewText(page).catch(() => "")).replace(/\s+/g, " ")
    const before = await placeText()
    const feedTab = page.getByRole("tab", { name: "후기", exact: true })
    await feedTab.click({ timeout: 5_000 })
    const feed = page.locator(".bb .feed")
    await page.waitForFunction(() => document.querySelectorAll(".bb .feed .review").length > 0, null, { timeout: 10_000 }).catch(() => {})
    check((await feedTab.getAttribute("aria-selected")) === "true", "후기 탭이 눌린 탭이 된다")
    check((await page.locator(".bb .place-view").count()) === 0, "후기 탭은 장소 화면 대신 후기를 보여 준다")
    const items = feed.locator(".review")
    check((await items.count()) === 20, `한 쪽에 20개다 (${await items.count()})`)
    const first = items.first()
    check((await first.innerText().catch(() => "")).includes("은하수 사냥꾼"), "최근에 올라온 후기부터다")
    check((await first.locator(".review-who .moon-badge").getAttribute("data-stage").catch(() => null)) === "GIBBOUS", "닉네임 옆에 그 사람의 달이 있다")
    check((await first.locator(".review-when").innerText().catch(() => "")).trim().length > 0, "다녀온 밤이 적혀 있다")
    check((await items.nth(2).getByRole("button", { name: /강릉시 왕산면/ }).count()) === 1, "위치를 공개한 좌표 후기도 그 자리로 가는 버튼이 있다")
    check((await items.nth(3).locator(".review-place-link").count()) === 0, "위치를 밝히지 않은 후기의 곳은 누를 수 없다")
    check((await feed.getByRole("button", { name: "위치 보기" }).count()) === 0, "후기 탭에는 위치 보기 버튼을 따로 두지 않는다")
    const thumb = await first.locator(".report-thumb").first().boundingBox()
    check(thumb && thumb.width >= 240, `사진을 크게 보여 준다 (${Math.round(thumb?.width ?? 0)}px)`)

    // 사진을 크게 열어 다음 사진으로 넘긴다. 뒤로 가기는 큰 사진만 닫는다
    await first.locator(".report-thumb").first().click()
    const sheet = page.locator(".bb .sheet")
    await sheet.locator(".media-view").waitFor({ timeout: 5_000 }).catch(() => {})
    check((await sheet.locator(".media-count").innerText().catch(() => "")).trim() === "1 / 2", "누른 사진부터 그 후기의 사진을 넘긴다")
    await page.keyboard.press("ArrowRight")
    await settle(page, 400)
    check((await sheet.locator(".media-count").innerText().catch(() => "")).trim() === "2 / 2", "다음 사진으로 넘긴다")
    {
      // 몇 번째 사진인지 보여 주는 점은 글 밑이 아니라 사진 바로 밑에 있다
      const stageBox = await sheet.locator(".media-stage").boundingBox()
      const dotsBox = await sheet.locator(".media-dots").boundingBox()
      const captionBox = await sheet.locator(".media-view figcaption").boundingBox()
      const gap = stageBox && dotsBox ? dotsBox.y - (stageBox.y + stageBox.height) : NaN
      check(
        gap >= 0 && gap <= 12 && captionBox && dotsBox.y < captionBox.y,
        `사진 위치 점은 사진 바로 밑, 글 위에 있다 (간격 ${Math.round(gap)}px)`,
      )
    }
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0 && (await feed.isVisible()), "뒤로 가기는 큰 사진만 닫고 후기 탭에 남는다")

    // 끝까지 내리면 다음 쪽을 받는다
    await items.last().scrollIntoViewIfNeeded()
    await page.waitForFunction(() => document.querySelectorAll(".bb .feed .review").length === 25, null, { timeout: 5_000 }).catch(() => {})
    check((await items.count()) === 25, `아래로 내리면 다음 쪽을 이어 붙인다 (${await items.count()})`)
    await page.evaluate(() => {
      window.scrollTo({ top: 0 })
      for (const node of document.querySelectorAll(".bb .panel > .view")) node.scrollTop = 0
    })

    // 후기가 남은 명소를 누르면 그 장소 화면이 열린다. 지금 보던 곳과 다른 명소를 고른다
    const target = before.includes("고성 미시령 옛길") ? "평창 육백마지기" : "고성 미시령 옛길"
    await feed.getByRole("button", { name: new RegExp(target) }).first().click()
    await page.waitForFunction((name) => document.querySelector(".bb .place-view .sky-text h1")?.textContent?.includes(name), target, { timeout: 5_000 }).catch(() => {})
    check((await page.locator(".bb .feed").count()) === 0 && (await placeText()).includes(target), `후기의 명소를 누르면 그 장소 화면이 열린다 (${target})`)
    await page.goBack()
    await page.waitForFunction(() => document.querySelectorAll(".bb .feed .review").length > 0, null, { timeout: 5_000 }).catch(() => {})
    check((await feed.isVisible()) && page.url().startsWith(BASE), "뒤로 가기는 장소 화면을 닫고 후기 탭으로 돌아온다")
    check((await items.count()) === 25, "돌아오면 받아 둔 후기가 그대로다")
    check((await feedTab.getAttribute("aria-selected")) === "true", "돌아오면 후기 탭이 눌려 있다")
    await page.goBack()
    await settle(page, 800)
    check((await page.locator(".bb .feed").count()) === 0 && page.url().startsWith(BASE), "한 번 더 뒤로 가면 후기 탭을 닫고 사이트에 남는다")
    check((await placeText()) === before, "후기 탭을 열기 전에 보던 장소 화면으로 돌아온다")
    if (kind === "mobile") {
      // 지도 탭에서 열었으면 뒤로 가기가 지도 탭으로 돌려보낸다
      const mapTab = page.getByRole("tab", { name: "지도" })
      await mapTab.click()
      await feedTab.click()
      await feed.waitFor({ timeout: 5_000 }).catch(() => {})
      await page.goBack()
      await settle(page, 800)
      check((await mapTab.getAttribute("aria-selected")) === "true" && (await page.locator(".bb .feed").count()) === 0, "지도 탭에서 연 후기 탭은 뒤로 가면 지도 탭으로 돌아간다")
    }
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 지도 검색에서 고른 곳이 기록으로 남는다. 비운 검색창을 다시 누르면 최근에 고른 순서로 보이고, 줄마다 좌표가 있다.
   * 기록을 눌러도 검색 결과를 누른 것과 같이 고른 자리 카드가 뜬다. 하나씩 지우거나 모두 지울 수 있고, 새로 고쳐도 남는다
   */
  async recentSearch(browser, kind) {
    const found = {
      "망향의 광장": { name: "망향의 광장", address: "전북특별자치도 진안군 정천면", latitude: 35.87521, longitude: 127.45813, source: "KAKAO" },
      "화악산": { name: "화악산", address: "경기도 가평군 북면", latitude: 37.9946674, longitude: 127.5034314, source: "OSM" },
    }
    const searches = []
    const cors = { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" }
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await fakePickApis(context)
        await context.route(/\/api\/v1\/geocode\/search\?/, (route) => {
          const q = new URL(route.request().url()).searchParams.get("q")
          searches.push(q)
          const data = Object.values(found).filter((place) => q.includes(place.name))
          return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ success: true, status: 200, message: "scenarios", data }) })
        })
      },
    })
    if (kind === "mobile") await page.getByRole("tab", { name: "지도" }).click()
    const box = page.getByRole("combobox", { name: "지도에서 장소 검색" })
    const options = page.locator(".bb .map-search [role=option]")
    const optionTexts = async () => (await options.allInnerTexts().catch(() => [])).map((text) => text.replace(/\s+/g, " ").trim())
    const pickName = () => page.locator(".bb .pickcard .nm:visible").first().innerText({ timeout: 5_000 }).catch(() => "")

    // 기록이 없으면 비운 검색창을 눌러도 아무것도 열리지 않는다
    await box.click()
    await settle(page, 400)
    check((await options.count()) === 0, "기록이 없으면 빈 검색창 아래에 아무것도 없다")

    for (const name of ["망향의 광장", "화악산"]) {
      await box.fill(name)
      const option = page.getByRole("option", { name: new RegExp(name) }).first()
      await option.waitFor({ timeout: 10_000 })
      const text = (await option.innerText()).replace(/\s+/g, " ")
      const place = found[name]
      const coords = `${place.latitude.toFixed(4)}, ${place.longitude.toFixed(4)}`
      check(text.includes(coords), `검색 결과 줄에 좌표가 있다 (${text})`)
      await option.click()
      await page.locator(".bb .pickcard").waitFor({ timeout: 10_000 })
      check((await pickName()) === name, `검색 결과를 고르면 그 자리 카드가 뜬다 (${name})`)
    }

    const asked = searches.length
    await box.click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .map-search [role=option]").length > 0, null, { timeout: 5_000 }).catch(() => {})
    let texts = await optionTexts()
    check(
      texts.length === 2 && texts[0].startsWith("화악산") && texts[1].startsWith("망향의 광장"),
      `비운 검색창을 누르면 최근에 고른 곳이 최근 순서로 보인다 (${texts.join(" / ")})`,
    )
    check(texts[1]?.includes("35.8752, 127.4581"), `기록 줄에도 좌표가 있다 (${texts[1]})`)
    check(searches.length === asked, "기록을 보여 줄 때는 검색 API를 부르지 않는다")

    // 기록을 누르면 검색 결과를 누른 것과 같다
    await options.filter({ hasText: "망향의 광장" }).first().click({ timeout: 5_000 }).catch(() => {})
    await settle(page, 600)
    check((await pickName()) === "망향의 광장", "기록을 누르면 그 자리 카드가 뜬다")
    await box.click()
    await settle(page, 400)
    texts = await optionTexts()
    check(texts[0]?.startsWith("망향의 광장") && texts.length === 2, `고른 기록은 맨 앞으로 오고 겹치지 않는다 (${texts.join(" / ")})`)

    // 새로 고쳐도 남는다
    await page.reload({ waitUntil: "domcontentloaded" })
    await page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
    if (kind === "mobile") await page.getByRole("tab", { name: "지도" }).click()
    await box.click()
    await page.waitForFunction(() => document.querySelectorAll(".bb .map-search [role=option]").length > 0, null, { timeout: 5_000 }).catch(() => {})
    check((await options.count()) === 2, `새로 고쳐도 기록이 남는다 (${await options.count()})`)

    // 하나씩 지우고, 모두 지운다
    await page.getByRole("button", { name: "화악산 기록 지우기" }).click({ timeout: 5_000 }).catch(() => {})
    await settle(page, 300)
    texts = await optionTexts()
    check(texts.length === 1 && texts[0].startsWith("망향의 광장"), `기록 하나를 지운다 (${texts.join(" / ")})`)
    check(await box.evaluate((node) => node === document.activeElement).catch(() => false), "지운 뒤에도 검색창에 초점이 남는다")
    await page.locator(".bb .map-search").getByRole("button", { name: "기록 지우기", exact: true }).click({ timeout: 5_000 }).catch(() => {})
    await settle(page, 300)
    check((await options.count()) === 0, "모두 지우면 목록이 닫힌다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 검색창에 좌표를 적으면 맨 위에 그 자리가 나온다. 고르면 지도가 그곳으로 가고, 지도의 빈 곳을 누른 것과 같은 카드가 뜬다.
   * 지원 범위 밖의 좌표는 그 줄을 보이지 않고 지명으로 찾는다
   */
  async coordSearch(browser, kind) {
    const searches = []
    const cors = { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" }
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await fakePickApis(context)
        await context.route(/\/api\/v1\/geocode\/search\?/, (route) => {
          searches.push(new URL(route.request().url()).searchParams.get("q"))
          return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ success: true, status: 200, message: "scenarios", data: [] }) })
        })
      },
    })
    if (kind === "mobile") await page.getByRole("tab", { name: "지도" }).click()
    await page.waitForSelector(".bb .pin", { timeout: 60_000 })
    await settle(page, 1500)
    const box = page.getByRole("combobox", { name: "지도에서 장소 검색" })
    const first = page.locator(".bb .map-search [role=option]").first()

    // 지원 범위 밖이면 좌표 줄이 없다
    await box.fill("40.7128, -74.0060")
    await settle(page, 800)
    const outside = await first.innerText({ timeout: 500 }).catch(() => "")
    check(!outside.includes("40.7128"), `범위 밖의 좌표는 그 자리 줄을 보이지 않는다 (${outside})`)
    check(searches.some((q) => q.includes("40.7128")), "범위 밖의 좌표는 지명으로 찾는다")

    const asked = searches.length
    await box.fill(`35°47'35"N 127°22'46"E`)
    await first.waitFor({ timeout: 5_000 }).catch(() => {})
    const text = (await first.innerText({ timeout: 1_000 }).catch(() => "")).trim()
    check(text === "35.7931, 127.3794", `도분초를 적으면 맨 위에 그 자리가 소수로 나온다 (${text})`)
    await settle(page, 600)
    check(searches.length === asked, `좌표로 읽히면 지명 검색을 부르지 않는다 (${searches.slice(asked).join(", ")})`)

    await box.press("Enter")
    const card = page.locator(".bb .pickcard:visible").first()
    await card.waitFor({ timeout: 10_000 }).catch(() => {})
    const cardText = (await card.innerText({ timeout: 1_000 }).catch(() => "")).replace(/\s+/g, " ")
    check(cardText.includes("35.793, 127.379"), `고르면 그 자리 카드가 뜬다 (${cardText.slice(0, 60)})`)
    check(cardText.includes("강릉시 왕산면 근처"), "카드는 지도의 빈 곳을 누른 것처럼 지역 이름을 받아 적는다")
    check(cardText.includes("앞으로 7일 보기"), "빈 곳을 누른 카드와 같은 버튼이 있다")

    // 지도가 그 자리로 옮겨 가 표식이 가운데에 온다
    await settle(page, 2500)
    const canvas = await page.locator(".bb .maplibregl-canvas:visible").first().boundingBox()
    const marker = await page.locator(".bb .pick:visible").first().boundingBox({ timeout: 2_000 }).catch(() => null)
    const off = canvas && marker ? Math.hypot(marker.x + marker.width / 2 - (canvas.x + canvas.width / 2), marker.y + marker.height / 2 - (canvas.y + canvas.height / 2)) : Infinity
    check(off < 40, `지도가 그 자리로 옮겨 간다 (가운데에서 ${Math.round(off)}px)`)

    // 고른 좌표도 기록에 남는다
    await box.click()
    await settle(page, 400)
    const recent = (await first.innerText({ timeout: 1_000 }).catch(() => "")).trim()
    check(recent.startsWith("35.7931, 127.3794"), `좌표로 고른 자리도 기록에 남는다 (${recent})`)
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },
  /**
   * 고른 자리나 명소의 카드에서 더 어두운 곳 찾기를 누르면 지도가 찾기 모드로 바뀐다. 장소 표식이 사라지고 기준 자리와
   * 찾은 곳만 남으며, 목록은 지도 위의 카드에 놓인다. 줄이나 표식을 누르면 그 줄에 로드뷰와 길찾기가 펼쳐지고,
   * 닫거나 뒤로 가면 켜기 전에 보던 카드로 돌아온다
   */
  async darkerPlaces(browser, kind) {
    const asked = []
    const radii = []
    let failFirst = true
    const cors = { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" }
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await fakePickApis(context)
        await context.route(/\/api\/v1\/recommendations\/darker\?/, (route) => {
          const url = new URL(route.request().url())
          const lat = Number(url.searchParams.get("lat"))
          const lon = Number(url.searchParams.get("lon"))
          const radiusKm = Number(url.searchParams.get("radiusKm"))
          asked.push(`${lat},${lon}`)
          radii.push(radiusKm)
          if (failFirst) {
            failFirst = false
            return route.fulfill({ status: 503, contentType: "application/json", headers: cors, body: JSON.stringify({ success: false, status: 503, message: "scenarios" }) })
          }
          const places = [
            { latitude: lat - 0.06, longitude: lon - 0.05, distanceKm: 8.1, travelMinutes: 11, withinKm: 10, skyBrightness: 0.6, skyClass: "DARK", skyRank: 1, parking: true, viewpoint: false, smallRoad: true },
            { latitude: lat - 0.15, longitude: lon - 0.12, distanceKm: 19.8, travelMinutes: 26, withinKm: 25, skyBrightness: 0.3, skyClass: "NATURAL", skyRank: 1, parking: false, viewpoint: false, smallRoad: true },
          ]
          // 범위를 넓히면 그 너머의 한 곳이 더 나온다
          if (radiusKm > 100) places.push({ latitude: lat + 1.2, longitude: lon + 0.9, distanceKm: 152.4, travelMinutes: 198, withinKm: 200, skyBrightness: 0.1, skyClass: "NATURAL", skyRank: 1, parking: true, viewpoint: true, smallRoad: true })
          return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ success: true, status: 200, message: "scenarios", data: { latitude: lat, longitude: lon, radiusKm, skyBrightness: 0.82, skyClass: "DARK", places } }) })
        })
      },
    })
    await pickOnMap(page, context, kind)
    const card = page.locator(".bb .pickcard:not(.finder):visible").first()
    const finder = page.locator(".bb .finder:visible").first()
    const pins = () => page.locator(".bb .pin:visible").count()
    const marks = () => page.locator(".bb .darker-mark:visible").count()
    const coordsOf = async () => ((await card.locator(".sb").innerText({ timeout: 2_000 }).catch(() => "")).match(/-?\d+\.\d+, -?\d+\.\d+/) ?? [""])[0]
    const origin = await coordsOf()
    const roadview = await card.getByRole("link", { name: "로드뷰" }).getAttribute("href")
    check(/^https:\/\/map\.kakao\.com\/link\/roadview\/\d+\.\d+,\d+\.\d+$/.test(roadview ?? ""), `고른 자리 카드에 그 자리의 로드뷰 링크가 있다 (${roadview})`)
    const pinsBefore = await pins()
    check(pinsBefore > 0 && (await marks()) === 0, `찾기 전에는 장소 표식만 있다 (장소 ${pinsBefore}곳)`)

    // 찾기 모드로 들어간다. 처음에는 일부러 실패시킨다
    await card.getByRole("button", { name: "더 어두운 곳 찾기" }).click()
    await finder.waitFor({ timeout: 5_000 })
    check((await sheetCount(page)) === 0, "목록은 시트가 아니라 지도 위의 카드에 뜬다")
    check(!(await card.isVisible()), "찾기 모드에서는 고른 자리의 카드가 목록 카드로 바뀐다")
    const retry = finder.getByRole("button", { name: "다시 찾기" })
    await retry.waitFor({ timeout: 5_000 }).catch(() => {})
    check(await retry.isVisible(), "찾지 못하면 다시 찾기 버튼이 나온다")
    await retry.click()
    const rows = finder.locator(".darker-row")
    await rows.first().waitFor({ timeout: 5_000 }).catch(() => {})
    await settle(page, 1500)
    check((await rows.count()) === 2, `다시 찾으면 찾은 곳이 줄마다 나온다 (${await rows.count()}줄)`)
    check(radii.at(-1) === 100, `처음에는 100km 안에서 찾는다 (${radii.at(-1)})`)
    check((await pins()) === 0, `찾기 모드에서는 다른 장소의 표식이 보이지 않는다 (${await pins()}곳)`)
    check((await marks()) === 2 && (await page.locator(".bb .darker-origin:visible").count()) === 1, "지도에 기준 자리와 찾은 곳만 찍힌다")
    const firstText = (await rows.first().innerText().catch(() => "")).replace(/\s+/g, " ")
    check(firstText.includes("차로 약 10분 · 8.1km") && firstText.includes("주차장 있음"), `줄에 걸리는 시간과 거리, 주차장이 있는지를 적는다 (${firstText})`)
    const secondText = (await rows.nth(1).innerText().catch(() => "")).replace(/\s+/g, " ")
    check(secondText.includes("길가"), `주차장이 없는 곳은 길가라고 적는다 (${secondText})`)
    check((await finder.getByRole("link", { name: "로드뷰" }).count()) === 0, "고르기 전에는 줄이 접혀 있다")

    // 줄을 누르면 그 줄이 펼쳐지고 지도의 표식이 칠해진다
    await rows.first().locator(".darker-go").click()
    await settle(page, 1500)
    const rowRoadview = await rows.first().getByRole("link", { name: "로드뷰" }).getAttribute("href").catch(() => null)
    const rowRoute = await rows.first().getByRole("link", { name: "길찾기" }).getAttribute("href").catch(() => null)
    check((rowRoadview ?? "").startsWith("https://map.kakao.com/link/roadview/") && rowRoadview !== roadview, `펼친 줄의 로드뷰는 찾은 곳의 것이다 (${rowRoadview})`)
    check((rowRoute ?? "").startsWith("https://map.kakao.com/link/to/"), `펼친 줄에 길찾기 링크가 있다 (${rowRoute})`)
    check(await rows.first().getByRole("button", { name: "앞으로 7일 보기" }).isVisible(), "펼친 줄에서 그 자리의 이번 주를 볼 수 있다")
    const onMark = async () => (await page.locator(".bb .darker-mark.on:visible").allInnerTexts()).join(",")
    check((await onMark()) === "1", `고른 줄의 표식이 지도에서 칠해진다 (${await onMark()})`)
    check((await marks()) === 2, "하나를 골라도 다른 찾은 곳의 표식은 남는다")

    // 지도의 표식을 눌러도 고를 수 있다
    await page.locator(".bb .darker-mark:visible").nth(1).click({ force: true })
    await settle(page, 1500)
    check((await rows.nth(1).getAttribute("data-on")) === "true" && (await onMark()) === "2", `표식을 누르면 그 줄이 펼쳐진다 (${await onMark()})`)

    // 펼친 줄의 북마크는 로그인 시트를 열고, 뒤로 가면 시트만 닫힌다
    await rows.nth(1).getByRole("button", { name: "로그인하고 북마크" }).click()
    await settle(page, 800)
    check((await sheetCount(page)) === 1, "로그인하지 않았으면 북마크가 로그인 시트를 연다")
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0 && (await finder.isVisible()), "뒤로 가면 시트만 닫히고 찾기 모드는 남는다")

    // 범위를 넓히면 그 범위로 다시 찾고, 고른 줄은 접힌다
    const radius = (km) => finder.getByRole("group", { name: "찾는 범위" }).getByRole("button", { name: `${km}km` })
    await radius(200).click()
    await rows.nth(2).waitFor({ timeout: 5_000 }).catch(() => {})
    await settle(page, 1500)
    check(radii.at(-1) === 200 && (await radius(200).getAttribute("aria-pressed")) === "true", `200km를 고르면 200km 안에서 다시 찾는다 (${radii.at(-1)})`)
    check((await rows.count()) === 3 && (await marks()) === 3, `넓힌 범위의 찾은 곳이 목록과 지도에 함께 나온다 (${await rows.count()}줄, 표식 ${await marks()}개)`)
    check((await onMark()) === "", `범위를 바꾸면 고른 줄이 접힌다 (${await onMark()})`)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/darker-radius-${kind}.png` })

    // 한 번 더 뒤로 가면 모드를 나가 켜기 전의 카드로 돌아온다
    await page.goBack()
    await settle(page, 800)
    check(!(await finder.isVisible()), "뒤로 가면 찾기 모드를 나간다")
    check((await coordsOf()) === origin, `켜기 전에 고른 자리의 카드로 돌아온다 (${origin} → ${await coordsOf()})`)
    check((await pins()) === pinsBefore && (await marks()) === 0, `장소 표식이 돌아오고 찾은 곳의 표식은 사라진다 (장소 ${await pins()}곳)`)

    // 같은 자리에서 다시 켜면 받아 둔 답을 쓴다. 닫기 버튼으로도 나간다
    const before = asked.length
    await card.getByRole("button", { name: "더 어두운 곳 찾기" }).click()
    await rows.first().waitFor({ timeout: 5_000 }).catch(() => {})
    check(asked.length === before, `같은 자리에서 다시 켜면 다시 묻지 않는다 (${asked.length - before}번 더 물음)`)
    await finder.getByRole("button", { name: "더 어두운 곳 찾기 닫기" }).click()
    await settle(page, 800)
    check(!(await finder.isVisible()) && (await coordsOf()) === origin, "닫기 버튼으로도 켜기 전의 카드로 돌아온다")

    // 명소의 카드에서도 켤 수 있다. 나가면 그 명소의 카드로 돌아온다
    await card.getByRole("button", { name: "고른 위치 지우기" }).click()
    await settle(page, 400)
    // 찾기 모드가 좁혀 놓은 지도를 전국으로 되돌려 장소 표식이 화면에 들어오게 한다
    await page.locator('.bb button[aria-label="위치 맞추기"]:visible').first().click()
    await settle(page, 1500)
    await page.locator(".bb .pin:visible").first().click({ force: true })
    const peek = page.locator(".bb .peek:not(.finder):visible").first()
    await peek.waitFor({ timeout: 5_000 }).catch(() => {})
    const spotName = ((await peek.locator(".nm").innerText({ timeout: 2_000 }).catch(() => "")).split("\n")[0] ?? "").trim()
    await peek.getByRole("button", { name: "더 어두운 곳 찾기" }).click()
    await rows.first().waitFor({ timeout: 5_000 }).catch(() => {})
    const basis = await finder.locator(".sb").innerText({ timeout: 2_000 }).catch(() => "")
    check(spotName !== "" && basis.includes(spotName), `명소의 카드에서 켜면 그 명소가 기준이다 (${spotName} / ${basis})`)
    check((await pins()) === 0 && (await marks()) === 3, `명소에서 켜도 찾은 곳만 보인다 (표식 ${await marks()}개)`)
    check(radii.at(-1) === 200, `다시 켜면 마지막에 고른 범위로 찾는다 (${radii.at(-1)})`)
    await finder.getByRole("button", { name: "더 어두운 곳 찾기 닫기" }).click()
    await settle(page, 800)
    const backName = await peek.locator(".nm").innerText({ timeout: 2_000 }).catch(() => "")
    check(backName.includes(spotName), `나가면 그 명소의 카드로 돌아온다 (${backName.split("\n")[0]})`)

    // 처음에 일부러 낸 503은 브라우저가 콘솔에 적는다
    const unexpected = errors.filter((error) => !/status of 503/.test(error))
    check(unexpected.length === 0, `콘솔 오류가 없다 ${unexpected.join(" / ")}`)
    await context.close()
  },

  /**
   * 겨울 통제로 길이 막힌 명소. 녹화본에는 없어서 밤 추천 응답에 두 곳을 넣어 준다. 올겨울 공지가 있는 정령치는 표식을
   * 누르면 경고 색 면의 경고창과 공지 버튼이 뜨고, 공지가 없는 적상산은 테두리만 있는 안내가 뜬다. 경고 아래에는 명소
   * 소개가 있어서 길이 막혀도 어떤 곳인지 볼 수 있다. 뒤로 가기로 닫히고,
   * 등급이 없는 표식이라 구름 레이어에서는 사라진다
   */
  async closedSpots(browser, kind) {
    const cors = { "access-control-allow-origin": BASE, "access-control-allow-credentials": "true" }
    const NOTICE = { title: "[지리산전북] 탐방로 통제구간 알림 (지방도 737호선 양방향 통제)", url: "https://m.knps.or.kr/main/ctrlDtl.do?rstId=0002" }
    const CLOSED = [
      { spotId: 68, name: "남원 정령치휴게소", latitude: 35.3637952, longitude: 127.5219979, closedFrom: "2026-11-19", closedUntil: "2027-03-31", notice: NOTICE },
      { spotId: 70, name: "무주 적상산 전망대", latitude: 35.9508, longitude: 127.6886, closedFrom: "2026-12-01", closedUntil: "2027-03-31" },
    ]
    const setup = (context) =>
      context.route(/\/api\/v1\/recommendations\/(tonight|nights\/\d{4}-\d{2}-\d{2})/, async (route) => {
        const body = await tape.json(route)
        if (body?.data) body.data.closedPlaces = CLOSED
        await route.fulfill({ json: body, headers: cors })
      })
    const { context, page, errors } = await open(browser, kind, { setup })
    if (kind === "mobile") await page.getByRole("tab", { name: "지도" }).click()
    await page.waitForSelector(".bb .pin.closed", { timeout: 60_000 }).catch(() => {})
    await settle(page, 1000)
    const closedPins = page.locator(".bb .pin.closed")
    check((await closedPins.count()) === 2, `막힌 명소 두 곳이 지도에 흐린 표식으로 있다 (${await closedPins.count()})`)

    await page.locator('.bb .pin.closed[aria-label^="남원 정령치휴게소"]').dispatchEvent("click")
    const strong = page.getByRole("dialog", { name: "남원 정령치휴게소" })
    await strong.waitFor({ timeout: 5_000 }).catch(() => {})
    const alert = strong.getByRole("alert")
    check((await alert.count()) === 1 && (await alert.innerText()).includes("지금은 길이 막혀 있어요"), "공지가 있는 곳은 경고창이 크게 뜬다")
    check((await alert.innerText()).includes("11월 19일부터 3월 31일까지"), "경고창에 통제 기간이 있다")
    const link = await strong.getByRole("link", { name: "통제 공지 보기" }).getAttribute("href").catch(() => null)
    check(link === NOTICE.url, `통제 공지로 가는 버튼이 있다: ${link}`)
    // 길이 막혀도 어떤 곳인지는 볼 수 있다
    await strong.locator(".about").waitFor({ timeout: 5_000 }).catch(() => {})
    check((await strong.innerText().catch(() => "")).includes("휴게소 주차장에 차를 대고 봐요."), "경고 아래에 명소 소개(가는 법)가 있다")
    await page.goBack()
    await settle(page, 400)
    check((await page.getByRole("dialog").count()) === 0, "뒤로 가기로 경고창이 닫힌다")

    await page.locator('.bb .pin.closed[aria-label^="무주 적상산 전망대"]').dispatchEvent("click")
    const soft = page.getByRole("dialog", { name: "무주 적상산 전망대" })
    await soft.waitFor({ timeout: 5_000 }).catch(() => {})
    check((await soft.getByRole("alert").count()) === 0, "공지가 없는 곳은 크게 경고하지 않는다")
    check((await soft.innerText()).includes("올겨울 공지는 찾지 못했으니"), "예년 기준이라는 것과 확인할 것을 알린다")
    check((await soft.getByRole("link", { name: "통제 공지 보기" }).count()) === 0, "공지가 없으면 공지 버튼도 없다")
    await soft.getByRole("button", { name: "닫기" }).click()

    await cloudLayer(page)
    await settle(page, 600)
    check((await closedPins.count()) === 0, "구름 레이어에서는 막힌 명소의 표식이 사라진다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 장소 화면의 "이날 밤에 가기"는 화면 아래 막대에 있다. 장소 화면을 열면 스크롤하지 않아도 보이고(좁은 화면은 아래 탭 위),
   * 장소 화면 끝까지 내려도 보이며 마지막 내용을 가리지 않는다. 장소 화면의 강조색 바탕 버튼은 이것 하나다.
   * 그 밤에 계획이 있으면 버튼 대신 계획이 있다는 표시와 떠날 시각을 둔다
   */
  async planBar(browser, kind) {
    const tonight = tapeTonight()
    {
      const { context, page, errors } = await open(browser, kind)
      const bar = page.locator(".bb .place-view .plan-bar")
      check(await bar.getByRole("button", { name: "이날 밤에 가기" }).isVisible().catch(() => false), "장소 화면 아래 막대에 이날 밤에 가기가 있다")
      check(await barInView(page), "장소 화면을 열면 스크롤하지 않아도 막대가 보인다")
      const filled = await filledAccents(page, ".bb .place-view")
      check(filled?.length === 1 && filled[0]?.includes("이날 밤에 가기"), `장소 화면의 강조색 바탕 버튼은 이날 밤에 가기 하나다: ${filled?.join(", ")}`)
      await scrollPlaceView(page, 0.5)
      check(await barInView(page), "장소 화면 중간까지 내려도 막대가 보인다")
      await scrollPlaceView(page, 1)
      check(await barInView(page), "장소 화면 끝까지 내려도 막대가 보인다")
      const covered = await page.evaluate(() => {
        const bar = document.querySelector(".bb .place-view .plan-bar")
        const last = bar?.previousElementSibling
        if (!bar || !last) return "막대나 마지막 내용이 없다"
        const gap = bar.getBoundingClientRect().top - last.getBoundingClientRect().bottom
        return gap >= -1 ? null : `${Math.round(-gap)}px 가린다`
      })
      check(covered === null, `끝까지 내리면 막대가 마지막 내용을 가리지 않는다 ${covered ?? ""}`)
      check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
      await context.close()
    }
    {
      const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
      const plans = fakePlans({
        now: tapeNow,
        origin: BASE,
        plans: [planOf({ id: 11, date: tonight, place: { spotId: 2 }, origin: { latitude: ORIGIN.latitude, longitude: ORIGIN.longitude, name: "마포구 근처" } })],
      })
      const { context, page, errors } = await open(browser, kind, {
        setup: async (context) => {
          await members.setup(context)
          await plans.setup(context)
        },
      })
      const go = page.locator(".bb .place-view .plan-bar").getByRole("link", { name: /이날 밤 계획이 있어요/ })
      await go.waitFor({ timeout: 15_000 }).catch(() => {})
      const text = (await go.innerText().catch(() => "")).replace(/\n/g, " ")
      check(text.includes("이날 밤 계획이 있어요") && text.includes("떠나요"), `계획한 밤이면 막대에 계획과 떠날 시각을 적는다: ${text}`)
      check((await page.locator(".bb .place-view .plan-go[data-fresh]").count()) === 0, "전에 세운 계획에서는 별이 켜지는 움직임이 없다")
      check(await barInView(page), "계획한 밤의 표시도 스크롤하지 않고 보인다")
      await go.click()
      await page.waitForURL(/\/plans\/11$/, { timeout: 15_000 }).catch(() => {})
      check(page.url().endsWith("/plans/11"), "누르면 그 계획 화면으로 간다")
      check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
      await context.close()
    }
  },

  /**
   * 장소 화면의 버튼 위계(docs/DESIGN.md "버튼"). 종, 북마크, 공유는 이름(aria-label)이 있는 44px 아이콘 버튼 한 줄이고, 북마크한 곳은
   * aria-pressed와 채운 아이콘으로 알린다. 강조색 바탕은 아래 막대의 이날 밤에 가기 하나이고, 막대 왼쪽에 어느 밤 어디인지 적는다.
   * 지도에서 고른 곳의 카드도 강조색 바탕은 하나이고, 덜 쓰는 동작은 바탕 없는 줄로 둔다
   */
  async placeActions(browser, kind) {
    const iconButtons = (page) =>
      page.locator(".bb .place-view .place-actions button").evaluateAll((nodes) =>
        nodes.map((node) => {
          const box = node.getBoundingClientRect()
          return { name: node.getAttribute("aria-label") ?? "", text: node.textContent.trim(), width: box.width, height: box.height, pressed: node.getAttribute("aria-pressed") }
        }),
      )
    {
      const { context, page, errors } = await open(browser, kind, { setup: fakePickApis })
      const name = (await heroName(page)).trim()
      const buttons = await iconButtons(page)
      check(buttons.length >= 2 && buttons.every((button) => button.name !== "" && button.text === ""), `북마크와 공유는 글자 없이 이름이 있는 아이콘 버튼이다 (${buttons.map((button) => `${button.name}:${button.text}`).join(", ")})`)
      check(buttons.every((button) => button.width >= 44 && button.height >= 44), `아이콘 버튼은 44px 이상이다 (${buttons.map((button) => `${Math.round(button.width)}x${Math.round(button.height)}`).join(", ")})`)
      const save = page.locator(".bb .place-view .place-actions").getByRole("button", { name: "북마크", exact: true })
      check((await save.getAttribute("aria-pressed").catch(() => null)) === "false", "북마크하지 않은 곳은 북마크 버튼이 눌리지 않은 상태다")
      const filled = await filledAccents(page, ".bb .place-view")
      check(filled?.length === 1 && filled[0] === "이날 밤에 가기", `강조색 바탕은 이날 밤에 가기 하나다 (${filled?.join(", ")})`)
      const bar = page.locator(".bb .place-view .plan-bar")
      const context2 = (await bar.locator(".plan-ctx").innerText().catch(() => "")).replace(/\n/g, " ")
      check(context2.includes("오늘 밤") && context2.includes(name), `막대 왼쪽에 어느 밤, 어디인지 적는다 (${context2})`)
      const boxOf = (locator) => locator.boundingBox({ timeout: 3_000 }).catch(() => null)
      const [ctxBox, goBox] = await Promise.all([boxOf(bar.locator(".plan-ctx")), boxOf(bar.getByRole("button", { name: "이날 밤에 가기" }))])
      check(ctxBox && goBox && goBox.x > ctxBox.x && goBox.height >= 44 && goBox.width >= 120, `이날 밤에 가기는 막대 오른쪽의 큰 알약이다 (${goBox ? `${Math.round(goBox.width)}x${Math.round(goBox.height)}` : "없음"})`)
      check(await barInView(page), "스크롤하지 않아도 이날 밤에 가기가 보인다")
      await save.click()
      await page.waitForSelector(".bb .login", { timeout: 5_000 }).catch(() => {})
      check((await page.locator(".bb .login").count()) === 1, "로그인하지 않고 북마크를 누르면 로그인 창이 뜬다")
      await page.keyboard.press("Escape")
      await settle(page, 400)

      await pickOnMap(page, context, kind)
      const card = page.locator(".bb .pickcard:visible").first()
      const pickFilled = await filledAccents(page, ".bb .pickcard")
      check(pickFilled !== null && pickFilled.length <= 1, `고른 곳의 카드도 강조색 바탕은 하나까지다 (${pickFilled?.join(", ")})`)
      const rows = await card.getByRole("button", { name: /더 어두운 곳 찾기|근처 후기|첫 후기/ }).evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).backgroundColor))
      check(rows.length === 2 && rows.every((color) => color === "rgba(0, 0, 0, 0)"), `더 어두운 곳 찾기와 근처 후기는 바탕 없는 줄이다 (${rows.join(", ")})`)
      check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
      await context.close()
    }
    {
      const spot = { name: "정천면망향의광장", address: "전북특별자치도 진안군 정천면 모정리", lat: 36.4336, lon: 126.356 }
      const bookmarks = [{ bookmarkId: 501, type: "CUSTOM", spotId: null, name: spot.name, address: spot.address, latitude: spot.lat, longitude: spot.lon, memo: null, alertEnabled: true }]
      const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
      const alerts = fakeAlerts({ origin: BASE, device: "ready" })
      const { context, page, errors } = await open(browser, kind, {
        setup: async (context) => {
          await members.setup(context)
          await alerts.setup(context)
          await fakeCustomPlace({ spot, bookmarks }).setup(context)
        },
      })
      await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
      const row = page.locator(".bb .row:visible", { hasText: spot.name }).first()
      await row.waitFor({ timeout: 15_000 })
      await row.click()
      await waitHero(page, spot.name)
      const actions = page.locator(".bb .place-view .place-actions")
      const save = actions.getByRole("button", { name: /^북마크됨/ })
      await save.waitFor({ timeout: 10_000 }).catch(() => {})
      check((await save.getAttribute("aria-pressed").catch(() => null)) === "true", "북마크한 곳은 북마크 버튼이 눌린 상태(aria-pressed)다")
      const look = await save.evaluate((node) => ({ fill: node.querySelector("svg")?.getAttribute("fill"), color: getComputedStyle(node).color })).catch(() => null)
      const star = await page.evaluate(() => {
        const probe = document.createElement("i")
        probe.style.color = "var(--star)"
        document.querySelector(".bb").appendChild(probe)
        const color = getComputedStyle(probe).color
        probe.remove()
        return color
      })
      check(look?.fill === "currentColor" && look?.color === star, `북마크한 곳은 아이콘을 별빛으로 채운다 (${JSON.stringify(look)})`)
      const buttons = await iconButtons(page)
      check(buttons.length === 3 && buttons.every((button) => button.name !== "" && button.width >= 44 && button.height >= 44), `종, 북마크, 공유 셋이 이름 있는 44px 버튼이다 (${buttons.map((button) => button.name).join(" / ")})`)
      const filled = await filledAccents(page, ".bb .place-view")
      check(filled?.length === 1 && filled[0] === "이날 밤에 가기", `북마크한 곳에서도 강조색 바탕은 이날 밤에 가기 하나다 (${filled?.join(", ")})`)
      check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
      await context.close()
    }
  },

  /**
   * 로그인하지 않고 장소 화면의 "이날 밤에 가기"를 누르면 로그인 창이 그 까닭과 함께 뜨고, 로그인하면 같은 장소와 밤으로
   * 계획 시트가 이어서 열린다. 소셜로 처음 가입해 페이지를 떠났다 돌아와도 닉네임을 정한 뒤 같은 밤으로 열린다
   */
  async planNeedLogin(browser, kind) {
    for (const way of ["email", "social"]) {
      const members =
        way === "email"
          ? fakeMembers({ nickname: "별지기", provider: "LOCAL", loggedIn: false })
          : fakeMembers({ nickname: "별지기4821", loggedIn: false, socialSignup: true })
      const plans = fakePlans({ now: tapeNow, origin: BASE })
      const { context, page, errors } = await open(browser, kind, {
        setup: async (context) => {
          await members.setup(context)
          await plans.setup(context)
        },
      })
      const name = (await heroName(page)).trim()
      // 장소 화면에서 내일 밤을 고른 뒤 누른다
      await page.locator(`${PLACE} button`).nth(1).click()
      await settle(page, 800)
      const go = page.locator(".bb .place-view .plan-bar").getByRole("button", { name: "이날 밤에 가기" })
      check(await go.isVisible().catch(() => false), "로그인하지 않아도 장소 화면에 이날 밤에 가기가 있다")
      await go.click()
      const sheet = page.locator(".bb .sheet")
      await page.getByLabel("이메일").waitFor({ timeout: 5_000 })
      check((await sheet.innerText()).includes("계획을 세우려면 로그인이 필요해요"), "로그인 창이 계획 때문에 열렸다고 알린다")
      if (way === "email") {
        await page.getByLabel("이메일").fill("star@example.com")
        await page.getByLabel("비밀번호").fill("password1!")
        await sheet.locator("form").getByRole("button", { name: "로그인" }).click()
      } else {
        await sheet.locator('[data-provider="kakao"]').click()
        const input = page.locator(".bb .sheet #nickname")
        await input.waitFor({ timeout: 90_000 })
        await sheet.getByRole("button", { name: "이대로 시작" }).click()
      }
      const title = sheet.locator(".sheet-head h2")
      await page.waitForFunction(() => document.querySelector(".bb .sheet .sheet-head h2")?.textContent === "이날 밤에 가기", null, { timeout: 30_000 }).catch(() => {})
      check((await title.innerText().catch(() => "")) === "이날 밤에 가기", `${way === "email" ? "이메일로 로그인하면" : "소셜로 가입하고 돌아와 닉네임을 정하면"} 계획 시트가 이어서 열린다`)
      const what = (await sheet.locator(".plan-what").innerText().catch(() => "")).replace(/\n/g, " ")
      check(what.includes(name) && what.includes("내일 밤"), `떠나기 전의 장소와 밤으로 연다: ${what}`)
      check((await pressedNight(page, PLACE)) === "내일 밤", "장소 화면도 고른 밤 그대로다")
      check(plans.server.lists >= 1, "로그인하면 계획 목록을 받는다")
      check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
      await context.close()
    }
  },

  /**
   * 로그인한 사람이 계획을 세운다. 출발 위치는 지금 있는 곳이 기본이고, 세우면 그 기기를 알림 받을 곳으로 등록한다.
   * 세운 뒤에는 장소 화면의 버튼이 계획한 밤이라고 바뀌고 계획 화면으로 간다. 첫 화면 맨 위에는 계획 카드가 생긴다
   */
  async planCreate(browser, kind) {
    const tonight = tapeTonight()
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const alerts = fakeAlerts({ origin: BASE, device: "ready" })
    const plans = fakePlans({ now: tapeNow, origin: BASE })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await alerts.setup(context)
        await plans.setup(context)
      },
    })
    const name = (await heroName(page)).trim()
    await page.locator(".bb .place-view .plan-bar").getByRole("button", { name: "이날 밤에 가기" }).click()
    const sheet = page.locator(".bb .sheet")
    await sheet.locator(".plan-what").waitFor({ timeout: 5_000 })
    await page.waitForFunction(() => document.querySelector(".bb .sheet .plan-origin-note")?.textContent?.includes("출발해요"), null, { timeout: 10_000 }).catch(() => {})
    check((await sheet.locator(".plan-origin-note").innerText().catch(() => "")).includes("출발해요"), "지금 있는 곳에서 출발하는 것이 기본이다")
    if (process.env.SHOTS) await settle(page, 1500).then(() => page.screenshot({ path: `${process.env.SHOTS}/plan-sheet-${kind}.png` }))
    // 계획한 밤의 표시가 처음 그려질 때 별이 켜지는 표시(data-fresh)가 붙는지 지켜본다. 붙었다가 곧 떨어지므로 그때 적어 둔다
    await page.evaluate(() => {
      new MutationObserver(() => {
        if (document.querySelector(".bb .place-view .plan-go[data-fresh]")) window.__planLit = true
      }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-fresh"] })
    })
    await sheet.getByRole("button", { name: "계획 세우기" }).click()
    await page.waitForFunction(() => document.body.innerText.includes("계획을 세웠어요"), null, { timeout: 10_000 }).catch(() => {})
    const created = plans.server.creates[0]
    check(
      created?.date === tonight && created?.spotId === 2 && created?.origin?.latitude === ORIGIN.latitude && created?.origin?.longitude === ORIGIN.longitude,
      `그 밤과 명소, 지금 있는 곳으로 세운다: ${JSON.stringify(created)}`,
    )
    check(alerts.server.registers.length === 1, `세우면 이 기기를 알림 받을 곳으로 등록한다 (${alerts.server.registers.length})`)
    check((await sheetCount(page)) === 0, "세우면 시트가 닫힌다")
    const go = page.locator(".bb .place-view .plan-bar").getByRole("link", { name: /이날 밤 계획이 있어요/ })
    await go.waitFor({ timeout: 10_000 }).catch(() => {})
    check(await go.isVisible().catch(() => false), "세운 뒤에는 아래 막대가 계획한 밤이라고 알린다")
    check(await page.evaluate(() => window.__planLit === true), "세운 순간 막대의 별이 한 번 켜진다")
    await page.waitForFunction(() => !document.querySelector(".bb .place-view .plan-go[data-fresh]"), null, { timeout: 3_000 }).catch(() => {})
    check((await page.locator(".bb .place-view .plan-go[data-fresh]").count()) === 0, "별은 한 번만 켜지고 끝난다")
    check(await barInView(page), "계획한 밤의 표시도 스크롤하지 않고 보인다")
    const card = page.locator(".bb .plan-card").first()
    check((await card.innerText().catch(() => "")).includes(name), "첫 화면 맨 위에 계획 카드가 생긴다")
    await go.click()
    await page.waitForURL(/\/plans\/100$/, { timeout: 15_000 }).catch(() => {})
    await page.locator(".bb .plan-view").waitFor({ timeout: 15_000 }).catch(() => {})
    check((await page.locator(".bb .plan-view").count()) === 1, "버튼을 다시 누르면 계획 화면으로 간다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 첫 화면의 계획 카드. 가까운 밤부터 놓고 밤, 장소, 등급, 달 한 줄을 보여 준다. 누르면 계획 화면이 열리고 뒤로 가면 돌아온다 */
  async planHome(browser, kind) {
    const tonight = tapeTonight()
    const tomorrow = new Date(Date.parse(`${tonight}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const plans = fakePlans({
      now: tapeNow,
      origin: BASE,
      plans: [
        planOf({ id: 12, date: tomorrow, place: { latitude: 37.71234, longitude: 128.61234, name: "고른 언덕" } }),
        planOf({ id: 11, date: tonight, place: { spotId: 2 }, origin: { latitude: ORIGIN.latitude, longitude: ORIGIN.longitude, name: "마포구 근처" } }),
      ],
    })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await plans.setup(context)
      },
    })
    const cards = page.locator(".bb .plan-card")
    await cards.first().waitFor({ timeout: 15_000 }).catch(() => {})
    const texts = (await cards.allInnerTexts()).map((text) => text.replace(/\n/g, " "))
    check(texts.length === 2, `계획마다 카드가 하나다 (${texts.length})`)
    check(texts[0]?.startsWith("오늘 밤 계획") && texts[0]?.includes("평창 육백마지기"), `가까운 밤부터 놓는다: ${texts[0]}`)
    check((await cards.first().locator(".rating").count()) > 0, "그 밤의 등급을 보여 준다")
    check(/달/.test(texts[0] ?? ""), `달 한 줄이 있다: ${texts[0]}`)
    check(texts[1]?.includes("고른 언덕") && texts[1]?.includes("아직 예보가 없어요"), `평가가 없는 계획은 예보가 없다고 적는다: ${texts[1]}`)
    await cards.first().click()
    await page.locator(".bb .plan-view").waitFor({ timeout: 15_000 }).catch(() => {})
    check(page.url().endsWith("/plans/11"), `카드를 누르면 그 계획 화면이 열린다: ${page.url()}`)
    const view = await page.locator(".bb .plan-view").innerText().catch(() => "")
    check(view.includes("떠날 시각") && view.includes("직선거리로 어림한"), "떠날 시각과 어림한 시간이라는 것을 적는다")
    check(view.includes("가는 날"), "오늘 밤 계획이면 가는 날을 보여 준다")
    check(!view.includes("하늘 밝기를 모르는 곳") && view.includes("국내 상위"), "계획의 장소에 하늘 밝기가 오면 장소 화면처럼 그 하늘을 적는다")
    if (process.env.SHOTS) await settle(page, 1500).then(() => page.screenshot({ path: `${process.env.SHOTS}/plan-page-${kind}.png`, fullPage: true }))
    await page.goBack()
    await page.locator(".bb .plan-card").first().waitFor({ timeout: 15_000 }).catch(() => {})
    check(new URL(page.url()).pathname === "/", "뒤로 가면 첫 화면으로 돌아온다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 예보가 나빠진 계획 화면. 다른 밤과 다른 곳을 보여 주고, 그대로 두면 접어 두며 다시 열어도 접혀 있다.
   * 밤 바꾸기를 누르면 그 밤으로 바꾼다
   */
  async planAlternatives(browser, kind) {
    const tonight = tapeTonight()
    const tomorrow = new Date(Date.parse(`${tonight}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const plans = fakePlans({
      now: tapeNow,
      origin: BASE,
      plans: [planOf({ id: 21, date: tonight, place: { spotId: 2 }, origin: { latitude: ORIGIN.latitude, longitude: ORIGIN.longitude }, lastToldLevel: "STRONG", level: "MAYBE" })],
    })
    const { context, page, errors } = await open(browser, kind, {
      path: "/plans/21",
      ready: ".bb .plan-view",
      placeView: false,
      setup: async (context) => {
        await members.setup(context)
        await plans.setup(context)
      },
    })
    const alts = page.locator(".bb .plan-alts")
    await alts.waitFor({ timeout: 10_000 }).catch(() => {})
    check((await alts.locator("h2").innerText().catch(() => "")) === "예보가 나빠졌어요", "알린 등급보다 나빠졌으면 그렇다고 적는다")
    const altText = await alts.innerText().catch(() => "")
    check(altText.includes("내일 밤"), `같은 곳의 더 좋은 밤을 보여 준다: ${altText.replace(/\n/g, " ")}`)
    check((await alts.getByRole("button", { name: "장소 바꾸기" }).count()) > 0, "같은 밤의 다른 곳도 보여 준다")
    await alts.getByRole("button", { name: "그대로 두기" }).click()
    await settle(page, 400)
    check((await alts.count()) === 0, "그대로 두면 다른 밤과 곳을 접는다")
    await page.reload({ waitUntil: "domcontentloaded" })
    await page.locator(".bb .plan-view").waitFor({ timeout: 30_000 })
    await settle(page, 800)
    check((await page.locator(".bb .plan-alts").count()) === 0, "다시 열어도 등급이 그대로면 접혀 있다")
    await page.evaluate(() => window.localStorage.removeItem("bb.planKeep.21"))
    await page.reload({ waitUntil: "domcontentloaded" })
    await page.locator(".bb .plan-alts").waitFor({ timeout: 30_000 }).catch(() => {})
    await page.locator(".bb .plan-alts").getByRole("button", { name: "밤 바꾸기" }).first().click()
    await page.waitForFunction(() => document.body.innerText.includes("밤을 바꿨어요"), null, { timeout: 10_000 }).catch(() => {})
    check(plans.server.patches[0]?.date === tomorrow && plans.server.patches[0]?.id === 21, `그 밤으로 바꾼다: ${JSON.stringify(plans.server.patches)}`)
    await settle(page, 800)
    check((await page.locator(".bb .plan-eyebrow").innerText().catch(() => "")).startsWith("내일 밤"), "바꾼 밤의 계획을 보여 준다")
    check((await page.locator(".bb .plan-alts").count()) === 0, "가장 좋은 밤으로 바꿨으면 다른 밤과 곳을 접는다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /** 계획 취소. 확인 창은 뒤로 가기로 닫히고, 취소하면 첫 화면으로 간다 */
  async planCancel(browser, kind) {
    const tonight = tapeTonight()
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const plans = fakePlans({ now: tapeNow, origin: BASE, plans: [planOf({ id: 21, date: tonight, place: { spotId: 2 } })] })
    const { context, page, errors } = await open(browser, kind, {
      path: "/plans/21",
      ready: ".bb .plan-view",
      placeView: false,
      setup: async (context) => {
        await members.setup(context)
        await plans.setup(context)
      },
    })
    const foot = page.locator(".bb .plan-foot").getByRole("button", { name: "계획 취소" })
    await foot.click()
    const sheet = page.locator(".bb .sheet")
    await sheet.waitFor({ timeout: 5_000 })
    check((await sheet.locator(".sheet-head h2").innerText()) === "계획을 취소할까요?", "취소하기 전에 묻는다")
    await page.goBack()
    await settle(page, 600)
    check((await sheetCount(page)) === 0 && new URL(page.url()).pathname === "/plans/21", "확인 창은 뒤로 가기로 닫히고 계획 화면에 남는다")
    check(plans.server.deletes.length === 0, "닫으면 취소하지 않는다")
    await foot.click()
    await sheet.locator(".btn.danger").click()
    await page.waitForURL((url) => url.pathname === "/", { timeout: 15_000 }).catch(() => {})
    check(plans.server.deletes[0] === 21, `취소하면 계획을 지운다: ${JSON.stringify(plans.server.deletes)}`)
    check(new URL(page.url()).pathname === "/", "취소하면 첫 화면으로 간다")
    await page.locator(".bb main .tonight").waitFor({ timeout: 30_000 }).catch(() => {})
    check((await page.locator(".bb .plan-card").count()) === 0, "첫 화면에 취소한 계획의 카드가 없다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()
  },

  /**
   * 다녀온 밤 묻기. 첫 화면 맨 위의 카드로 하나씩 묻는다. 못 갔으면 까닭 하나, 다녀와서 달랐으면 무엇이 달랐는지 여러 개와
   * 한 줄 의견을 보낸다. 닫기로 넘기면 다시 묻지 않는다
   */
  async planFeedback(browser, kind) {
    const tonight = tapeTonight()
    const daysAgo = (n) => new Date(Date.parse(`${tonight}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
    const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
    const plans = fakePlans({
      now: tapeNow,
      origin: BASE,
      feedbackDue: [
        planOf({ id: 31, date: daysAgo(1), place: { spotId: 1 }, status: "PAST" }),
        planOf({ id: 32, date: daysAgo(2), place: { spotId: 8 }, status: "PAST" }),
      ],
    })
    const { context, page, errors } = await open(browser, kind, {
      setup: async (context) => {
        await members.setup(context)
        await plans.setup(context)
      },
    })
    const card = page.locator(".bb .fb-card")
    await card.waitFor({ timeout: 15_000 })
    const [, month, day] = daysAgo(2).split("-").map(Number)
    check((await card.locator(".fb-q").innerText()) === `${month}월 ${day}일 밤 고성 미시령 옛길 다녀오셨나요?`, "오래된 계획부터 날짜로 묻는다")
    check((await card.locator(".fb-anon").innerText()).includes("이름 없이 공개될 수 있어요"), "나중에 이름 없이 공개될 수 있다고 적는다")
    if (process.env.SHOTS) await settle(page, 1500).then(() => page.screenshot({ path: `${process.env.SHOTS}/feedback-card-${kind}.png` }))
    await card.getByRole("button", { name: "못 갔어요" }).click()
    await card.getByRole("button", { name: "일정이 생겨서" }).click()
    await page.waitForFunction(() => document.querySelector(".bb .fb-card .fb-q")?.textContent?.startsWith("어젯밤"), null, { timeout: 10_000 }).catch(() => {})
    check(JSON.stringify(plans.server.feedbacks[0]) === JSON.stringify({ id: 32, went: false, missedReason: "SCHEDULE" }), `못 간 까닭을 보낸다: ${JSON.stringify(plans.server.feedbacks[0])}`)
    check((await card.locator(".fb-q").innerText().catch(() => "")) === "어젯밤 강릉 안반데기 다녀오셨나요?", "보내면 다음 계획을 어젯밤으로 묻는다")

    await card.getByRole("button", { name: "다녀왔어요" }).click()
    check((await card.locator(".fb-q").innerText()) === "앱이 알려 준 것과 비슷했나요?", "다녀왔으면 앱과 비슷했는지 묻는다")
    await card.getByRole("button", { name: "달랐어요" }).click()
    const send = card.getByRole("button", { name: "보내기" })
    check(await send.isDisabled(), "무엇이 달랐는지 고르기 전에는 보낼 수 없다")
    await card.getByRole("button", { name: "구름" }).click()
    await card.getByRole("button", { name: "주변 불빛" }).click()
    await card.getByLabel("한 줄 의견").fill("  자정부터 구름이 몰려왔어요 ")
    if (process.env.SHOTS) await settle(page, 1500).then(() => page.screenshot({ path: `${process.env.SHOTS}/feedback-reasons-${kind}.png` }))
    await send.click()
    await card.waitFor({ state: "detached", timeout: 10_000 }).catch(() => {})
    check(
      JSON.stringify(plans.server.feedbacks[1]) ===
        JSON.stringify({ id: 31, went: true, matched: false, reasons: ["CLOUD", "NEARBY_LIGHT"], comment: "자정부터 구름이 몰려왔어요" }),
      `달랐던 것과 한 줄 의견을 보낸다: ${JSON.stringify(plans.server.feedbacks[1])}`,
    )
    check((await card.count()) === 0, "다 답하면 카드가 사라진다")
    check((await page.locator("body").innerText()).includes("의견을 남겼어요"), "남겼다고 알린다")
    check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
    await context.close()

    // 닫기로 넘기면 묻지 않기로 하고 카드를 치운다
    const skipping = fakePlans({ now: tapeNow, origin: BASE, feedbackDue: [planOf({ id: 33, date: daysAgo(1), place: { spotId: 2 }, status: "PAST" })] })
    const second = await open(browser, kind, {
      setup: async (context) => {
        await fakeMembers({ nickname: "별지기", provider: "LOCAL" }).setup(context)
        await skipping.setup(context)
      },
    })
    const skipCard = second.page.locator(".bb .fb-card")
    await skipCard.waitFor({ timeout: 15_000 })
    await skipCard.getByRole("button", { name: "이 계획은 묻지 않기" }).click()
    await skipCard.waitFor({ state: "detached", timeout: 10_000 }).catch(() => {})
    check(skipping.server.skips[0] === 33 && skipping.server.feedbacks.length === 0, `넘기면 묻지 않기로 한다: ${JSON.stringify(skipping.server.skips)}`)
    check((await skipCard.count()) === 0, "넘기면 카드가 사라진다")
    check(second.errors.length === 0, `콘솔 오류가 없다 ${second.errors.join(" / ")}`)
    await second.context.close()
  },

  /**
   * 메뉴의 의견 보내기. 로그인하지 않아도 보낼 수 있고, 갈래를 고르지 않으면 막는다. 보고 있던 주소를 함께 보낸다.
   * 너무 많이 보내 막히면(429) 그렇다고 알린다
   */
  async feedbackSend(browser, kind) {
    for (const status of [201, 429]) {
      const plans = fakePlans({ now: tapeNow, origin: BASE, generalStatus: status })
      const { context, page, errors } = await open(browser, kind, { setup: (context) => plans.setup(context) })
      const settings = await openSettings(page)
      await settings.getByRole("button", { name: /의견 보내기/ }).click()
      const sheet = page.locator(".bb .sheet")
      await page.waitForFunction(() => document.querySelector(".bb .sheet .sheet-head h2")?.textContent === "의견 보내기", null, { timeout: 5_000 }).catch(() => {})
      check((await sheet.locator(".sheet-head h2").innerText()) === "의견 보내기", "메뉴에서 의견 보내기 시트를 연다")
      check((await sheet.innerText()).includes("이름 없이 공개될 수 있어요"), "나중에 이름 없이 공개될 수 있다고 적는다")
      await page.getByLabel("의견", { exact: true }).fill("안반데기 주차장이 공사 중이에요")
      await sheet.getByRole("button", { name: "보내기" }).click()
      check((await fieldError(page)).includes("무엇에 관한 의견인지"), "갈래를 고르지 않으면 막는다")
      check(plans.server.general.length === 0, "막으면 보내지 않는다")
      await sheet.getByRole("button", { name: "명소" }).click()
      await sheet.getByRole("button", { name: "보내기" }).click()
      if (status === 201) {
        await sheet.waitFor({ state: "detached", timeout: 10_000 }).catch(() => {})
        const sent = plans.server.general[0]
        check(sent?.category === "SPOT" && sent?.comment === "안반데기 주차장이 공사 중이에요" && sent?.path === "/" && sent?.token === false, `로그인하지 않고 보고 있던 주소와 함께 보낸다: ${JSON.stringify(sent)}`)
        check((await page.locator("body").innerText()).includes("의견을 보냈어요"), "보냈다고 알린다")
      } else {
        await waitFieldError(page, "많이 보내서")
        check((await fieldError(page)).includes("의견을 많이 보내서"), "너무 많이 보냈으면 잠시 막혔다고 알린다")
        check((await sheetCount(page)) === 1, "막히면 시트가 그대로 있다")
      }
      check(errors.filter((text) => !/status of 429/.test(text)).length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
      await context.close()
    }
  },
}

/**
 * 사이트에 들어오면 "처음 별 보러 간다면" 안내가 뜬다. 뒤로 가기는 사이트를 떠나지 않고 안내만 닫고, 같은 방문에서는
 * 새로 고쳐도 다시 뜨지 않는다. 다음에 들어오면(새 탭) 또 뜨고, 다시 보지 않기를 고르면 그 뒤로는 설정에서만 열린다.
 * 안내 안의 적색 화면 버튼은 설정의 적색 화면과 같은 값이다.
 */
scenarios["들어올 때마다 가기 전 안내를 띄우고, 다시 보지 않기를 고르면 띄우지 않는다"] = async (browser, kind) => {
  const { context, page, errors } = await open(browser, kind, { firstVisit: true })
  const guideOf = (target) => target.getByRole("dialog", { name: "처음 별 보러 간다면" })
  const guide = guideOf(page)
  await guide.waitFor({ timeout: 5_000 }).catch(() => {})
  check(await guide.isVisible(), "들어오면 안내가 뜬다")
  const tips = guide.locator(".fg-tip")
  const drawn = await tips.evaluateAll((items) => items.filter((item) => item.querySelector(".fg-art svg")).length)
  check((await tips.count()) >= 9 && drawn === (await tips.count()), `줄마다 그림이 있다 (${drawn}/${await tips.count()}줄)`)
  const text = (await guide.innerText()).replace(/\s+/g, " ")
  for (const word of ["참고만", "후기와 사진", "로드뷰", "돗자리", "미등", "빨간 셀로판"]) check(text.includes(word), `안내에 "${word}"가 있다`)
  check((await guide.locator('a.fg-more[href="/guide/first-night"]').count()) === 1, "안내 끝에 처음 가는 날 안내 페이지로 가는 링크가 있다")
  const overflow = await guide.evaluate((node) => node.scrollWidth - node.clientWidth)
  check(overflow <= 0, `안내가 옆으로 넘치지 않는다 (${overflow}px)`)
  check(!(await guide.getByRole("checkbox", { name: "다시 보지 않기" }).isChecked()), "다시 보지 않기는 꺼져 있다")
  // 다시 보지 않기와 확인 버튼은 내용을 내리지 않아도 화면 안에 있다
  const inView = async () => {
    const view = page.viewportSize()
    const boxes = [await guide.getByRole("checkbox", { name: "다시 보지 않기" }).boundingBox(), await guide.getByRole("button", { name: "확인했어요" }).boundingBox()]
    return boxes.every((box) => box && box.y >= 0 && box.y + box.height <= view.height)
  }
  check((await guide.evaluate((node) => node.scrollTop)) === 0 && (await inView()), "스크롤하지 않아도 다시 보지 않기와 확인 버튼이 보인다")
  await guide.evaluate((node) => node.scrollTo(0, node.scrollHeight))
  await settle(page, 200)
  check(await inView(), "끝까지 내려도 그 자리에 있다")
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/first-guide-end-${kind}.png` })
  await guide.evaluate((node) => node.scrollTo(0, 0))
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/first-guide-${kind}.png` })

  await page.goBack()
  await settle(page, 600)
  check((await sheetCount(page)) === 0, "뒤로 가면 안내가 닫힌다")
  check(page.url().startsWith(BASE), `뒤로 가도 사이트에 남는다 (${page.url()})`)

  await page.reload({ waitUntil: "domcontentloaded" })
  await page.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
  await settle(page)
  check((await sheetCount(page)) === 0, "같은 방문에서는 새로 고쳐도 다시 뜨지 않는다")

  // 다음에 들어온 것처럼 새 탭으로 연다. 탭마다 방문이 따로다
  const enter = async () => {
    const next = await context.newPage()
    await next.goto(BASE, { waitUntil: "domcontentloaded" })
    await next.waitForSelector(".bb .tonight .sky-text h1", { timeout: 90_000 })
    await settle(next)
    return next
  }
  const second = await enter()
  check(await guideOf(second).isVisible(), "다음에 들어오면 다시 뜬다")
  await guideOf(second).getByRole("checkbox", { name: "다시 보지 않기" }).check()
  // 닫는 길과 상관없이 남아야 한다. 버튼이 아니라 뒤로 가기로 닫는다
  await second.goBack()
  await settle(second, 600)
  check((await second.locator(".bb .sheet").count()) === 0 && second.url().startsWith(BASE), "다시 보지 않기를 고르고 뒤로 가기로 닫는다")
  await second.close()

  const third = await enter()
  check((await third.locator(".bb .sheet").count()) === 0, "다시 보지 않기를 고른 뒤에는 들어와도 뜨지 않는다")
  await third.close()

  const settings = await openSettings(page)
  await settings.getByRole("button", { name: "처음 별 보러 간다면" }).click()
  await guide.waitFor({ timeout: 5_000 }).catch(() => {})
  check(await guide.isVisible(), "설정에서는 열린다")
  check(await guide.getByRole("checkbox", { name: "다시 보지 않기" }).isChecked(), "설정에서 열면 다시 보지 않기가 켜져 있다")
  await guide.getByRole("button", { name: "적색 화면 켜기" }).click()
  await settle(page, 300)
  check((await page.evaluate(() => document.documentElement.dataset.red)) === "1", "안내에서 적색 화면을 켠다")
  check((await guide.getByRole("button", { name: "적색 화면 끄기" }).count()) === 1, "켠 뒤에는 끄기 버튼으로 바뀐다")
  await guide.getByRole("checkbox", { name: "다시 보지 않기" }).uncheck()
  await guide.getByRole("button", { name: "확인했어요" }).click()
  await settle(page, 600)
  check((await sheetCount(page)) === 0, "확인했어요로 닫힌다")
  const stored = await page.evaluate(() => localStorage.getItem("byeolbolil-settings"))
  check(stored?.includes('"redScreen":true'), "켠 적색 화면이 설정에 남는다")

  const fourth = await enter()
  check(await guideOf(fourth).isVisible(), "다시 보지 않기를 풀면 다음에 들어올 때 다시 뜬다")
  await fourth.close()
  check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
  await context.close()
}

/**
 * 장소 화면 맨 위에 그 장소가 그 밤 후보 가운데 몇 번째로 좋은 곳인지 적는다. 첫 화면은 1위라 "가장 좋은 곳"이고,
 * 목록에서 다른 줄을 누르면 그 줄의 번호와 같은 순위로 바뀐다(녹화본에 이번 주가 있는 두 번째 줄로 본다). 날짜 칸에서 다른 밤을 고르면 그 밤의 순위는 모르므로 지운다.
 */
scenarios["장소 화면에 그 밤 몇 번째로 좋은 곳인지 적는다"] = async (browser, kind) => {
  const { context, page, errors } = await open(browser, kind)
  const why = page.locator(".bb .place-view .place-why")
  const first = (await why.innerText().catch(() => "")).trim()
  check(first === "오늘 밤 별 보기 가장 좋은 곳", `첫 화면의 장소는 오늘 밤 가장 좋은 곳이라고 적는다 (${first})`)

  // 목록의 두 번째 줄을 누르면 장소 화면이 그 장소로 바뀌고, 순위도 그 줄의 번호를 따른다
  const row = page.locator(".bb .side .row.ranked").nth(1)
  const rowName = (await row.locator(".row-name, b, strong").first().innerText().catch(() => "")).trim()
  await row.click()
  await settle(page)
  const second = (await why.innerText().catch(() => "")).trim()
  check(/^오늘 밤 (별 보기 2번째로 좋은 곳|후보 가운데 2번째)$/.test(second), `두 번째 줄을 누르면 2번째라고 적는다 (${second})`)
  const shownName = await heroName(page)
  check(rowName === "" || shownName.includes(rowName) || rowName.includes(shownName), `장소 화면이 누른 줄의 장소다 (${rowName} / ${shownName})`)

  // 이 장소의 다른 밤을 고르면 순위 줄이 사라지고, 돌아오면 다시 나온다
  const nights = page.locator(".bb .place-view .nights button")
  await nights.nth(1).click()
  await settle(page)
  check((await why.count()) === 0, "장소 화면에서 다른 밤을 고르면 순위를 적지 않는다")
  await nights.nth(0).click()
  await settle(page)
  check(((await why.innerText().catch(() => "")).trim()) === second, "오늘 밤으로 돌아오면 다시 적는다")

  // 목록의 밤을 내일로 바꾸면 그 밤의 1위가 뜨고 "내일 밤"으로 적는다
  await page.locator(".bb .side .nights button").nth(1).click()
  await page.waitForFunction(() => document.querySelector(".bb .place-view .place-why")?.textContent?.startsWith("내일 밤"), null, { timeout: 15_000 }).catch(() => {})
  const tomorrow = (await why.innerText().catch(() => "")).trim()
  check(/^내일 밤 (별 보기 가장 좋은 곳|후보 가운데 1번째)$/.test(tomorrow) || (await why.count()) === 0, `내일 밤의 후보로 바꾸면 내일 밤으로 적는다 (${tomorrow})`)
  check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
  await context.close()
}

/**
 * 북마크한 곳마다 좋은 밤 알림을 켜고 끈다. 계정 알림이 꺼진 채로 장소 카드의 종을 누르면 계정 알림까지 켜지고 종이 켜진다.
 * 다시 누르면 그곳만 꺼지고 계정 알림은 켜진 채다. 설정의 "알림 받을 곳"에도 같은 값이 보이고, 거기서 켜면 카드의 종도 켜진다.
 */
scenarios["북마크한 곳마다 알림을 켜고 끈다"] = async (browser, kind) => {
  const spot = { name: "정천면망향의광장", address: "전북특별자치도 진안군 정천면 모정리", lat: 36.4336, lon: 126.356 }
  const bookmarks = [
    { bookmarkId: 501, type: "CUSTOM", spotId: null, name: spot.name, address: spot.address, latitude: spot.lat, longitude: spot.lon, memo: null, alertEnabled: true },
  ]
  const members = fakeMembers({ nickname: "별지기", provider: "LOCAL" })
  const alerts = fakeAlerts({ origin: BASE, device: "ready" })
  const { context, page, errors } = await open(browser, kind, {
    setup: async (context) => {
      await members.setup(context)
      await alerts.setup(context)
      await fakeCustomPlace({ spot, bookmarks }).setup(context)
    },
  })
  await page.locator(".bb .acct.on").waitFor({ timeout: 30_000 })
  const row = page.locator(".bb .row:visible", { hasText: spot.name }).first()
  await row.waitFor({ timeout: 15_000 })
  await row.click()
  await waitHero(page, spot.name)
  const bell = page.locator(".bb .place-view").getByRole("button", { name: /^좋은 밤 알림/ }).first()
  await bell.waitFor({ timeout: 10_000 })
  check((await bell.getAttribute("aria-pressed")) === "false", "계정 알림이 꺼져 있으면 종이 꺼져 보인다")

  await bell.click()
  await page.locator('.bb .place-view button[aria-pressed="true"][aria-label^="좋은 밤 알림"]').waitFor({ timeout: 10_000 }).catch(() => {})
  check(alerts.server.settings.enabled === true && alerts.server.registers.length === 1, "종을 누르면 이 기기를 구독하고 계정 알림을 켠다")
  check((await bell.getAttribute("aria-pressed")) === "true", "계정 알림이 켜지면 그곳의 종이 켜진다")

  await bell.click()
  await page.locator('.bb .place-view button[aria-pressed="false"][aria-label^="좋은 밤 알림"]').waitFor({ timeout: 10_000 }).catch(() => {})
  check(bookmarks[0].alertEnabled === false, "다시 누르면 그곳의 알림을 서버에서 끈다")
  check(alerts.server.settings.enabled === true, "그곳만 끄고 계정 알림은 켜 둔다")

  const sheet = await openSettings(page)
  const places = sheet.getByRole("group", { name: "알림 받을 곳" })
  const choice = places.getByRole("button", { name: spot.name })
  check((await choice.getAttribute("aria-pressed").catch(() => null)) === "false", "설정의 알림 받을 곳에도 꺼진 곳으로 보인다")
  await choice.click()
  await settle(page, 600)
  check(bookmarks[0].alertEnabled === true, "설정에서 다시 켜면 서버에서도 켠다")
  await page.keyboard.press("Escape")
  await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 5_000 }).catch(() => {})
  check((await bell.getAttribute("aria-pressed")) === "true", "설정에서 켠 것이 장소 카드의 종에도 보인다")
  check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
  await context.close()
}

/**
 * 장소 카드는 등급만 말한다. 관측 점수는 같은 등급 안의 순서를 정하는 값이라, 별 세 개인 밤에 69점이 나란히 보이면
 * 등급과 다른 말을 하는 것처럼 읽혔다(#47). 숫자는 설정의 고급에서 켠 사람에게만 카드와 밤 띠에 보인다.
 * 모레부터의 밤은 결론 줄에 예보가 바뀔 수 있다고 적고, 나흘 뒤부터는 날짜 칸의 별을 흐리게 그린다(#48).
 * 사흘 뒤의 "밤새 흐려요"가 오늘 밤과 똑같이 확정처럼 보였다.
 */
scenarios["점수는 고급에서 켜고, 먼 밤은 예보가 바뀔 수 있다고 알린다"] = async (browser, kind) => {
  const { context, page, errors } = await open(browser, kind)
  const card = page.locator(".bb .place-view .tonight").first()
  const facts = () => card.locator(".quick").innerText().catch(() => "")
  const change = card.locator(".why .why-change")
  const band = card.locator(".band")
  const bandText = async () => {
    await band.focus()
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    const text = (await band.getAttribute("aria-valuetext")) ?? ""
    await page.keyboard.press("Escape")
    return text
  }

  const first = await facts()
  check(!/관측 점수|\d+점/.test(first), `기본 설정의 장소 카드에는 점수가 없다: ${first.replace(/\s+/g, " ")}`)
  check(!(await bandText()).includes("점수"), "밤 띠를 훑어도 시간별 점수가 나오지 않는다")
  check((await change.count()) === 0, "오늘 밤에는 예보가 바뀔 수 있다고 적지 않는다")

  const nights = page.locator(`${PLACE} button`)
  await nights.nth(1).click()
  await settle(page)
  check((await change.count()) === 0, "내일 밤에도 적지 않는다")
  await nights.nth(2).click()
  await settle(page)
  check((await change.innerText().catch(() => "")).includes("예보는 바뀔 수 있어요"), "모레 밤을 고르면 결론 줄에 예보가 바뀔 수 있다고 적는다")
  check((await nights.nth(3).getAttribute("data-confidence")) === "medium", "사흘 뒤까지는 날짜 칸의 별을 그대로 그린다")
  check((await nights.nth(4).getAttribute("data-confidence")) === "low", "나흘 뒤부터는 날짜 칸의 별을 흐리게 그린다")
  await nights.nth(0).click()
  await settle(page)

  const sheet = await openSettings(page)
  await sheet.locator("details.adv summary").click()
  await sheet.getByRole("group", { name: "관측 점수" }).getByRole("button", { name: "보기" }).click()
  await page.keyboard.press("Escape")
  await page.waitForFunction(() => document.querySelectorAll(".bb .sheet").length === 0, null, { timeout: 5_000 }).catch(() => {})
  await settle(page, 600)
  check(/관측 점수/.test(await facts()), "고급에서 켜면 장소 카드에 점수가 보인다")
  check((await bandText()).includes("점수"), "고급에서 켜면 밤 띠에 시간별 점수가 보인다")
  check(errors.length === 0, `콘솔 오류가 없다 ${errors.join(" / ")}`)
  await context.close()
}

await waitForTurn(`scenarios ${BASE}`)
const browser = await chromium.launch({
  // 화면이 없는 환경에서도 WebGL 지도가 그려지게 한다
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
})
try {
  for (const [name, run] of Object.entries(scenarios)) {
    if (ONLY && ONLY !== name) continue
    for (const kind of Object.keys(VIEWPORTS)) {
      console.log(`\n== ${name} (${kind})`)
      try {
        await run(browser, kind)
      } catch (error) {
        check(false, `${name} (${kind}) 도중 멈췄다: ${error.message.split("\n")[0]}`)
      }
    }
  }
} finally {
  await browser.close()
}
tape.save()
if (tape.misses().length > 0) {
  check(false, `녹화본에 없는 요청 ${tape.misses().length}개. --record로 다시 녹화한다: ${tape.misses().slice(0, 5).join(", ")}`)
}
if (failures.length > 0) {
  console.error(`\n실패 ${failures.length}건\n  ${failures.join("\n  ")}`)
  process.exit(1)
}
console.log("\n모두 통과")
