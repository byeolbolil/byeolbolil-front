/**
 * 관측 후기 API를 브라우저 안에서 흉내 낸다. 후기는 사람이 남기는 것이라 녹화본으로 틀 수 없다(api-tape.mjs의 NOT_TAPED).
 * 서버처럼 한 사람이 한 명소의 한 밤에 하나를 남기고, 다시 남기면 고쳐 쓴다. 로그인했는지는 Authorization 머리로만 본다.
 *
 * @param {{ origin: string, nickname?: string, seed?: Array<{ nickname: string, nightDate: string, outcome: string, conditions?: string[] }> }} options
 *   seed는 어느 명소를 열어도 다른 사람이 남겨 둔 후기다
 */
export function fakeReports({ origin, nickname = "별지기", seed = [] }) {
  let nextId = 100
  const server = {
    reports: [],
    puts: [],
    deletes: [],
  }
  const seeded = (spotId) =>
    seed.map((item, index) => ({ reportId: index + 1, spotId, conditions: [], mine: false, ...item }))
  const cors = {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-allow-methods": "GET, PUT, DELETE, OPTIONS",
  }
  const reply = (route, status, body) =>
    route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) })
  const shape = ({ reportId, nightDate, nickname: name, outcome, conditions }) => ({
    reportId,
    nightDate,
    nickname: name,
    outcome,
    conditions,
  })

  const setup = async (context) => {
    await context.route(/\/api\/v1\/spots\/\d+\/reports(\/[^/?]+)?(\?.*)?$/, (route) => {
      const request = route.request()
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      const [, spot, night] = new URL(request.url()).pathname.match(/\/spots\/(\d+)\/reports(?:\/([^/]+))?/)
      const spotId = Number(spot)
      const loggedIn = Boolean(request.headers()["authorization"])
      const own = server.reports.filter((item) => item.spotId === spotId)

      if (request.method() === "GET") {
        const all = [...own, ...seeded(spotId)].sort((a, b) => (a.nightDate === b.nightDate ? b.reportId - a.reportId : a.nightDate < b.nightDate ? 1 : -1))
        const counts = { CLEAR: 0, PARTLY: 0, CLOUDED: 0, NO_ACCESS: 0 }
        for (const item of all) counts[item.outcome] += 1
        return reply(route, 200, {
          success: true,
          status: 200,
          message: "scenarios",
          data: {
            spotId,
            total: all.length,
            counts,
            recent: all.slice(0, 20).map(shape),
            mine: loggedIn ? own.map(shape) : [],
          },
        })
      }
      if (!loggedIn) return reply(route, 401, { success: false, status: 401, message: "인증이 필요합니다." })
      if (request.method() === "PUT") {
        const body = request.postDataJSON()
        server.puts.push({ spotId, nightDate: night, ...body })
        const order = ["STREETLIGHTS", "MANY_CARS", "ICY_ROAD", "RESTROOM_LOCKED"]
        const conditions = order.filter((value) => (body.conditions ?? []).includes(value))
        let report = own.find((item) => item.nightDate === night)
        if (report) Object.assign(report, { outcome: body.outcome, conditions })
        else {
          report = { reportId: nextId++, spotId, nightDate: night, nickname, outcome: body.outcome, conditions }
          server.reports.push(report)
        }
        return reply(route, 200, { success: true, status: 200, message: "scenarios", data: shape(report) })
      }
      if (request.method() === "DELETE") {
        server.deletes.push({ spotId, nightDate: night })
        const index = server.reports.findIndex((item) => item.spotId === spotId && item.nightDate === night)
        if (index < 0) return reply(route, 404, { success: false, status: 404, message: "그 밤에 남긴 후기가 없습니다." })
        server.reports.splice(index, 1)
        return reply(route, 200, { success: true, status: 200, message: "scenarios" })
      }
      return reply(route, 405, { success: false, status: 405, message: "scenarios" })
    })
  }
  return { server, setup }
}
