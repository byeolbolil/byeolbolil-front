/**
 * 계획과 피드백 API(백엔드 저장소 docs/API.md "계획", "의견")를 브라우저 안에서 흉내 낸다. 계획은 사람이 세우는 것이라
 * 녹화본으로 틀 수 없다(api-tape.mjs의 NOT_TAPED).
 *
 * 계획의 밤(`night`)은 녹화본의 이번 주 응답에서 가져온다. 녹화본에 이번 주가 있는 명소(평창 육백마지기, 2)만 평가가 붙고,
 * 다른 곳은 예보가 없는 계획으로 답한다. 같은 밤의 다른 곳은 녹화본의 오늘 밤 추천에서 고른다.
 *
 * @param {{ origin: string, plans?: object[], feedbackDue?: object[], generalStatus?: number }} options
 *   plans, feedbackDue는 `planOf`로 만든 계획. generalStatus는 의견 보내기의 답(429면 막힌 것으로 답한다)
 */
import { readFileSync } from "node:fs"

const TAPE = JSON.parse(readFileSync(new URL("./fixtures/scenarios-api.json", import.meta.url), "utf8")).responses
const tapeData = (key) => (TAPE[key] ? JSON.parse(TAPE[key].body).data : null)
const WEEK_SPOT_2 = tapeData("GET /api/v1/recommendations/week?spotId=2&minClearHours=3&preferBefore=02%3A00")?.places?.[0] ?? null
const TONIGHT = tapeData("GET /api/v1/recommendations/tonight?lat=37.55&lon=126.91&minClearHours=3&preferBefore=02%3A00&maxTravelMinutes=180")

/** 녹화본에 있는 명소의 이름과 좌표 */
function spotOf(spotId) {
  const listed = TONIGHT?.places.find((place) => place.spotId === spotId)
  if (listed) return { name: listed.name, latitude: listed.latitude, longitude: listed.longitude }
  if (WEEK_SPOT_2 && spotId === 2) return { name: WEEK_SPOT_2.name, latitude: WEEK_SPOT_2.latitude, longitude: WEEK_SPOT_2.longitude }
  return { name: `명소 ${spotId}`, latitude: 37.5, longitude: 128.5 }
}

function nightOf(place, date) {
  if (place.spotId !== 2 || !WEEK_SPOT_2) return undefined
  return WEEK_SPOT_2.nights.find((night) => night.date === date)
}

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
 * 계획 하나. `place`는 `{ spotId }`이거나 `{ latitude, longitude, name }`이다
 * @param {{ id: number, date: string, place: object, status?: string, origin?: object, lastToldLevel?: string, feedback?: object, closed?: boolean }} plan
 */
export function planOf({ id, date, place, status = "PLANNED", origin = null, lastToldLevel = null, feedback = null, closed = false }) {
  const where =
    place.spotId !== undefined
      ? { type: "SPOT", spotId: place.spotId, ...spotOf(place.spotId) }
      : { type: "POINT", name: place.name ?? "고른 위치", latitude: place.latitude, longitude: place.longitude }
  const plan = { id, date, status, place: where }
  if (origin) {
    plan.origin = origin
    plan.travelMinutes = travelMinutes(origin, where)
  }
  const night = nightOf(where, date)
  if (night) plan.night = night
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

export function fakePlans({ origin, plans = [], feedbackDue = [], generalStatus = 201 }) {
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
  const reply = (route, status, data, message = "scenarios") =>
    route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify({ success: status < 300, status, message, data }) })
  const fail = (route, status, message) => reply(route, status, null, message)
  const find = (id) => server.plans.find((plan) => plan.id === id) ?? server.feedbackDue.find((plan) => plan.id === id) ?? null

  /** 다른 밤(같은 곳)과 다른 곳(같은 밤). 지금 계획보다 좋은 것만 */
  const RANK = { STRONG: 3, GOOD: 2, MAYBE: 1, NO: 0 }
  const alternativesOf = (plan) => {
    const current = RANK[plan.night?.level] ?? -1
    const nights =
      plan.place.spotId === 2 && WEEK_SPOT_2
        ? WEEK_SPOT_2.nights
            .filter((night) => night.date !== plan.date && RANK[night.level] > current)
            .map((night) => ({ date: night.date, level: night.level, ...(night.bestWindow ? { bestWindow: night.bestWindow } : {}) }))
        : []
    const places =
      TONIGHT && TONIGHT.date === plan.date
        ? TONIGHT.places.filter((place) => place.spotId !== plan.place.spotId && RANK[place.level] >= Math.max(current, 0)).slice(0, 3)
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

      if (id === null) {
        if (method === "GET") {
          server.lists += 1
          return reply(route, 200, { plans: server.plans, feedbackDue: server.feedbackDue })
        }
        server.creates.push(body)
        if (server.plans.some((plan) => plan.date === body.date)) return fail(route, 409, "이날 밤에는 이미 계획이 있습니다.")
        const place = body.spotId !== undefined ? { spotId: body.spotId } : { latitude: body.latitude, longitude: body.longitude, name: body.name }
        const plan = planOf({ id: server.nextId++, date: body.date, place, origin: body.origin ?? null })
        server.plans.push(plan)
        server.plans.sort((a, b) => (a.date < b.date ? -1 : 1))
        return reply(route, 201, plan)
      }

      const plan = find(id)
      if (!plan) return fail(route, 404, "계획을 찾을 수 없습니다.")
      if (parts[1] === "feedback") {
        if (parts[2] === "skip") server.skips.push(id)
        else {
          if (plan.feedback) return fail(route, 409, "이미 남긴 피드백입니다.")
          server.feedbacks.push({ id, ...body })
          plan.feedback = body
        }
        server.feedbackDue = server.feedbackDue.filter((item) => item.id !== id)
        return reply(route, 200, null)
      }
      if (method === "GET") return reply(route, 200, { ...plan, alternatives: alternativesOf(plan) })
      if (method === "DELETE") {
        server.deletes.push(id)
        server.plans = server.plans.filter((item) => item.id !== id)
        return reply(route, 200, null)
      }
      // PATCH
      server.patches.push({ id, ...body })
      const date = body.date ?? plan.date
      if (date !== plan.date && server.plans.some((item) => item.id !== id && item.date === date)) return fail(route, 409, "이날 밤에는 이미 계획이 있습니다.")
      const place =
        body.spotId !== undefined
          ? { spotId: body.spotId }
          : body.latitude !== undefined
            ? { latitude: body.latitude, longitude: body.longitude, name: body.name }
            : plan.place.spotId !== undefined
              ? { spotId: plan.place.spotId }
              : plan.place
      const next = planOf({ id, date, place, origin: body.origin ?? plan.origin ?? null, lastToldLevel: plan.lastToldLevel ?? null })
      server.plans = server.plans.map((item) => (item.id === id ? next : item))
      return reply(route, 200, next)
    })
    await context.route(/\/api\/v1\/feedback$/, (route) => {
      const request = route.request()
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      server.general.push({ ...request.postDataJSON(), token: Boolean(request.headers()["authorization"]) })
      if (generalStatus === 429) return fail(route, 429, "요청이 너무 많습니다.")
      return reply(route, generalStatus, null)
    })
  }
  return { server, setup }
}
