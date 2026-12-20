/**
 * 계획과 피드백 API(백엔드 저장소 docs/API.md 19 "밤 계획과 피드백")를 브라우저 안에서 흉내 낸다. 계획은 사람이 세우는 것이라
 * 녹화본으로 틀 수 없다(api-tape.mjs의 NOT_TAPED). 상태 코드와 오류 봉투는 실제 서버를 따른다: 만들기와 피드백, 의견은 201,
 * 취소는 200에 data 없음, 건너뛰기는 200과 계획. 한 밤에 계획은 하나(409), 취소했거나 없는 계획은 404, 한국 밖 좌표는 400,
 * 피드백은 그 밤 18:00(한국 시간) 전이면 400, 두 번이면 409, 의견은 빈 글이면 400.
 *
 * 계획의 밤(`night`)은 녹화본의 이번 주 응답에서 가져온다. 녹화본에 이번 주가 있는 명소(평창 육백마지기, 2)만 평가가 붙고,
 * 다른 곳은 예보가 없는 계획으로 답한다. 같은 밤의 다른 곳은 녹화본의 오늘 밤 추천에서 고른다. 장소의 하늘 밝기
 * (`skyBrightness`, `skyClass`, `skyRank`, `skyGrade`)는 녹화본의 그 명소 값이고, 좌표로 고른 곳에는 `sky`로 준 값만 붙인다.
 *
 * @param {{ origin: string, plans?: object[], feedbackDue?: object[], generalStatus?: number, now?: () => Date }} options
 *   plans, feedbackDue는 `planOf`로 만든 계획. generalStatus는 의견 보내기의 답(429면 막힌 것으로 답한다).
 *   now는 브라우저 시계(녹화한 시각)에 맞춘 지금이다. 오늘 밤과 피드백을 받을 수 있는 때를 여기에 견준다
 */
import { readFileSync } from "node:fs"

const TAPE = JSON.parse(readFileSync(new URL("./fixtures/scenarios-api.json", import.meta.url), "utf8")).responses
const tapeData = (key) => (TAPE[key] ? JSON.parse(TAPE[key].body).data : null)
const WEEK_SPOT_2 = tapeData("GET /api/v1/recommendations/week?spotId=2&minClearHours=3&preferBefore=02%3A00")?.places?.[0] ?? null
const TONIGHT = tapeData("GET /api/v1/recommendations/tonight?lat=37.55&lon=126.91&minClearHours=3&preferBefore=02%3A00&maxTravelMinutes=180")

const SKY_KEYS = ["skyBrightness", "skyClass", "skyRank", "skyGrade"]
const skyOf = (item) => Object.fromEntries(SKY_KEYS.filter((key) => item?.[key] !== undefined && item?.[key] !== null).map((key) => [key, item[key]]))

/** 녹화본에 있는 명소의 이름과 좌표, 하늘 밝기. 없는 명소면 null(서버는 404) */
function spotOf(spotId) {
  const listed = TONIGHT?.places.find((place) => place.spotId === spotId)
  if (listed) return { name: listed.name, latitude: listed.latitude, longitude: listed.longitude, ...skyOf(listed) }
  if (WEEK_SPOT_2 && spotId === 2) return { name: WEEK_SPOT_2.name, latitude: WEEK_SPOT_2.latitude, longitude: WEEK_SPOT_2.longitude, ...skyOf(WEEK_SPOT_2) }
  return null
}

function nightOf(place, date) {
  if (place.spotId !== 2 || !WEEK_SPOT_2) return undefined
  return WEEK_SPOT_2.nights.find((night) => night.date === date)
}

/** 서버가 받는 한국 둘레(대략). 둘레 밖 좌표는 400으로 답한다 */
const inKorea = (lat, lon) => lat >= 33 && lat <= 38.7 && lon >= 124.5 && lon <= 131

/** 서버처럼 직선거리의 1.3배를 시속 60km로 어림한다 */
function travelMinutes(from, to) {
  const rad = Math.PI / 180
  const dLat = (to.latitude - from.latitude) * rad
  const dLon = (to.longitude - from.longitude) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(from.latitude * rad) * Math.cos(to.latitude * rad) * Math.sin(dLon / 2) ** 2
  const km = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(((km * 1.3) / 60) * 60)
}

/**
 * 계획 하나. `place`는 `{ spotId }`이거나 `{ latitude, longitude, name, sky? }`이다. 지난 계획(PAST)에는 서버처럼
 * `night`, `travelMinutes`, `departAt`이 없다. `level`은 녹화본에 없는 나쁜 밤을 꾸밀 때 그 밤의 등급만 바꾼다
 * @param {{ id: number, date: string, place: object, status?: string, origin?: object, lastToldLevel?: string, feedback?: object, closed?: boolean, level?: string }} plan
 */
export function planOf({ id, date, place, status = "PLANNED", origin = null, lastToldLevel = null, feedback = null, closed = false, level = null }) {
  const where =
    place.spotId !== undefined
      ? { type: "SPOT", spotId: place.spotId, ...(spotOf(place.spotId) ?? { name: `명소 ${place.spotId}`, latitude: 37.5, longitude: 128.5 }) }
      : { type: "POINT", name: place.name ?? "고른 위치", latitude: place.latitude, longitude: place.longitude, ...skyOf(place.sky) }
  const plan = { id, date, status, place: where }
  if (origin) plan.origin = origin
  const past = status === "PAST"
  if (origin && !past) plan.travelMinutes = travelMinutes(origin, where)
  const night = past || closed ? undefined : nightOf(where, date)
  if (night) plan.night = level ? { ...night, level } : night
  if (night?.bestWindow && plan.travelMinutes !== undefined) {
    const depart = new Date(Date.parse(night.bestWindow.start) - plan.travelMinutes * 60_000 + 9 * 3600_000)
    plan.departAt = depart.toISOString().slice(11, 16)
  }
  if (closed) plan.closed = true
  if (lastToldLevel) {
    plan.lastToldLevel = lastToldLevel
    plan.lastToldAt = `${date}T15:00:00+09:00`
  }
  if (feedback) plan.feedback = feedback
  return plan
}

const kstDate = (ms) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 10)
const tonightAt = (ms) => kstDate(ms - 4 * 3600_000)
const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

export function fakePlans({ origin, plans = [], feedbackDue = [], generalStatus = 201, now = () => new Date() }) {
  const server = {
    plans: [...plans],
    feedbackDue: [...feedbackDue],
    creates: [],
    patches: [],
    deletes: [],
    feedbacks: [],
    skips: [],
    general: [],
    lists: 0,
    nextId: 100,
  }
  const cors = {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  }
  const send = (route, status, body) => route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) })
  const reply = (route, status, data) => send(route, status, { success: true, status, message: "scenarios", ...(data === undefined ? {} : { data }) })
  const fail = (route, status, message, data) => send(route, status, { success: false, status, message, ...(data ? { data } : {}) })
  const all = () => [...server.plans, ...server.feedbackDue]
  const find = (id) => all().find((plan) => plan.id === id) ?? null

  /** 장소 부분을 읽는다. 서버처럼 spotId 하나, 또는 latitude, longitude, name 셋이어야 한다 */
  const placeOf = (body) => {
    const hasSpot = body.spotId !== undefined
    const coords = ["latitude", "longitude", "name"].filter((key) => body[key] !== undefined)
    if (hasSpot && coords.length > 0) return { error: [400, "명소와 좌표를 함께 보낼 수 없습니다."] }
    if (hasSpot) return spotOf(body.spotId) ? { place: { spotId: body.spotId } } : { error: [404, "관측지를 찾을 수 없습니다."] }
    if (coords.length === 0) return { place: null }
    if (coords.length < 3) return { error: [400, "유효성 검사에 실패하였습니다."] }
    if (!inKorea(body.latitude, body.longitude)) return { error: [400, "지금은 한국 안의 위치만 볼 수 있어요."] }
    return { place: { latitude: body.latitude, longitude: body.longitude, name: body.name } }
  }

  /** 다른 밤(같은 곳)과 다른 곳(같은 밤). 계획한 밤보다 등급이 높은 것만, STRONG이거나 지난 밤이면 없다 */
  const RANK = { STRONG: 3, GOOD: 2, MAYBE: 1, NO: 0 }
  const alternativesOf = (plan) => {
    if (plan.status === "PAST" || plan.night?.level === "STRONG") return { nights: [], places: [] }
    const current = RANK[plan.night?.level] ?? -1
    const nights =
      plan.place.spotId === 2 && WEEK_SPOT_2
        ? WEEK_SPOT_2.nights
            .filter((night) => night.date !== plan.date && RANK[night.level] > current)
            .map((night) => ({ date: night.date, level: night.level, ...(night.bestWindow ? { bestWindow: night.bestWindow } : {}) }))
        : []
    const places =
      TONIGHT && TONIGHT.date === plan.date
        ? TONIGHT.places.filter((place) => place.spotId !== plan.place.spotId && RANK[place.level] > current).slice(0, 3)
        : []
    return { nights, places }
  }

  const setup = async (context) => {
    await context.route(/\/api\/v1\/plans(\/|\?|$)/, (route) => {
      const request = route.request()
      const method = request.method()
      if (method === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      if (!request.headers()["authorization"]) return fail(route, 401, "인증이 필요합니다.")
      const parts = new URL(request.url()).pathname.split("/").slice(4)
      const id = parts[0] ? Number(parts[0]) : null
      const body = method === "GET" || method === "DELETE" ? null : (request.postDataJSON() ?? {})
      const tonight = tonightAt(now().getTime())

      if (id === null) {
        if (method === "GET") {
          server.lists += 1
          return reply(route, 200, { plans: server.plans, feedbackDue: server.feedbackDue })
        }
        server.creates.push(body)
        if (typeof body.date !== "string" || body.date < tonight || body.date > addDays(tonight, 6)) return fail(route, 400, "오늘 밤부터 7일 안의 밤만 정할 수 있습니다.")
        const read = placeOf(body)
        if (read.error) return fail(route, read.error[0], read.error[1])
        if (!read.place) return fail(route, 400, "유효성 검사에 실패하였습니다.")
        if (server.plans.some((plan) => plan.date === body.date)) return fail(route, 409, "이 밤에는 이미 계획이 있습니다.")
        const plan = planOf({ id: server.nextId++, date: body.date, place: read.place, origin: body.origin ?? null })
        server.plans.push(plan)
        server.plans.sort((a, b) => (a.date < b.date ? -1 : 1))
        return reply(route, 201, plan)
      }

      const plan = find(id)
      if (!plan) return fail(route, 404, "계획을 찾을 수 없습니다.")
      if (parts[1] === "feedback") {
        if (parts[2] === "skip") {
          server.skips.push(id)
          server.feedbackDue = server.feedbackDue.filter((item) => item.id !== id)
          return reply(route, 200, plan)
        }
        // 그 밤 18:00(한국 시간)부터 받는다
        if (now().getTime() < Date.parse(`${plan.date}T18:00:00+09:00`)) return fail(route, 400, "계획한 날 저녁 6시부터 남길 수 있습니다.")
        if (plan.feedback) return fail(route, 409, "이미 피드백을 남겼습니다.")
        server.feedbacks.push({ id, ...body })
        plan.feedback = body
        server.feedbackDue = server.feedbackDue.filter((item) => item.id !== id)
        return reply(route, 201, plan)
      }
      if (method === "GET") return reply(route, 200, { ...plan, alternatives: alternativesOf(plan) })
      if (method === "DELETE") {
        server.deletes.push(id)
        server.plans = server.plans.filter((item) => item.id !== id)
        server.feedbackDue = server.feedbackDue.filter((item) => item.id !== id)
        return reply(route, 200, undefined)
      }
      // PATCH: 보낸 것만 바뀐다. 출발지는 바꿀 수만 있고 지울 수 없다
      server.patches.push({ id, ...body })
      const date = body.date ?? plan.date
      if (date !== plan.date && server.plans.some((item) => item.id !== id && item.date === date)) return fail(route, 409, "이 밤에는 이미 계획이 있습니다.")
      const read = placeOf(body)
      if (read.error) return fail(route, read.error[0], read.error[1])
      const place = read.place ?? (plan.place.spotId !== undefined ? { spotId: plan.place.spotId } : plan.place)
      const next = planOf({ id, date, place, origin: body.origin ?? plan.origin ?? null, lastToldLevel: plan.lastToldLevel ?? null })
      server.plans = server.plans.map((item) => (item.id === id ? next : item))
      return reply(route, 200, next)
    })
    await context.route(/\/api\/v1\/feedback$/, (route) => {
      const request = route.request()
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      const body = request.postDataJSON() ?? {}
      server.general.push({ ...body, token: Boolean(request.headers()["authorization"]) })
      if (generalStatus === 429) return fail(route, 429, "요청이 너무 많습니다.")
      if (typeof body.comment !== "string" || body.comment.trim() === "") return fail(route, 400, "유효성 검사에 실패하였습니다.", { comment: "의견을 적어 주세요." })
      return reply(route, 201, { id: server.general.length })
    })
  }
  return { server, setup }
}
