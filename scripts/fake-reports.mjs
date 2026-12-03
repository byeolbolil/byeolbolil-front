/**
 * 관측 후기 API를 브라우저 안에서 흉내 낸다. 후기는 사람이 남기는 것이라 녹화본으로 틀 수 없다(api-tape.mjs의 NOT_TAPED).
 * 서버처럼 한 사람이 한 명소의 한 밤에 하나를 남기고, 다시 남기면 고쳐 쓴다. 로그인했는지는 Authorization 머리로만 본다.
 *
 * 후기의 사진과 영상(업로드 주소, 저장소에 바로 올리기, 완료 알림, 지우기, 신고)과 장비 묶음도 흉내 낸다.
 * 저장소는 https://upload.fake-r2.test 로 올리고 https://img.fake-r2.test 에서 읽는다. 서버처럼 올라온 크기와 형식을 본다.
 *
 * 좌표 후기와 근처, 전국, 지도 레이어 API(/api/v1/reports...)도 흉내 낸다. 좌표 후기는 위치를 공개하지 않았으면 남에게
 * 좌표를 주지 않고, 한국 밖의 좌표는 400, 하루 개수를 넘으면 429로 답한다. 거리는 재지 않고 `placed`에 적힌 값을 쓴다.
 *
 * @param {{ origin: string, nickname?: string, seed?: Array<{ nickname: string, nightDate: string, outcome: string, conditions?: string[], text?: string, media?: object[] }>, seedImage?: Buffer, placed?: object[], reportMap?: { points: object[], areas: object[] }, dailyLimit?: number, areaName?: string }} options
 *   seed는 어느 명소를 열어도 다른 사람이 남겨 둔 후기다. seed의 media 주소는 seedImage로 답한다
 *   own은 내가 전에 남겨 둔 후기다. 처음 연 명소에 내 후기로 들어간다
 *   adjacent는 명소 바로 옆(300m 안)에 위치를 공개하고 남긴 좌표 후기다. 처음 연 명소의 `recent`에 `spotId: null`로 들어가고 total에도 센다.
 *   mine이면 내 후기로 `mine`에는 들지 않고(서버와 같다) /api/v1/reports/{id}로만 고치고 지운다. 위치 공개를 끄면 목록에서 빠진다
 *   placed는 다른 사람이 근처에 남겨 둔 자리가 있는 후기다(좌표 후기나 다른 명소의 후기). 근처와 전국 목록에 나온다
 *   reportMap은 지도 레이어가 줄 자리다. 내가 남긴 좌표 후기는 저절로 더해진다
 *   profiles는 회원의 프로필이다. 회원 번호마다 { nickname, moon, nights, photos, reports }이고, reports 항목의 spotId가 "listed"이면
 *   마지막으로 연 명소다. 한 쪽은 pageSize개이고(기본 20) 없는 회원은 404로 답한다
 *   후기마다 처음 남긴 시각 createdAt이 있으면 그대로 싣는다. 새로 남긴 후기에는 now()의 시각이 붙는다(브라우저 시계에 맞춘다)
 *   photos는 명소별 공개 사진 요약(GET /api/v1/reports/photos/summary)이다. 명소 번호마다 { count, nicknames? }이고
 *   최근 사진은 count장까지(다섯 장까지) 만들어 seedImage로 답한다. 적지 않은 명소는 사진이 없는 것으로 빠진다.
 *   failSummary면 요약을 500으로 답한다. 받은 명소 번호는 server.summaryQueries에 남는다
 *   failUploads는 저장소에 올리기를 처음 몇 번 500으로 답한다. server.holdUploads()를 부르면 server.releaseUploads()까지
 *   저장소에 올리기의 답을 미룬다(올리는 중의 화면을 보려고)
 */
export function fakeReports({
  origin,
  nickname = "별지기",
  seed = [],
  own: ownSeed = [],
  adjacent: adjacentSeed = [],
  seedImage = null,
  placed = [],
  reportMap = { points: [], areas: [] },
  dailyLimit = 10,
  areaName = "강릉시 왕산면",
  profiles = {},
  pageSize = 20,
  failUploads = 0,
  photos = {},
  failSummary = false,
  now = () => new Date(),
}) {
  let uploadsToFail = failUploads
  let uploadGate = null
  let openGate = null
  let lastSpot = 0
  let nextId = 100
  let nextMedia = 500
  let nextGear = 1
  const server = {
    reports: [],
    puts: [],
    deletes: [],
    /** 업로드 주소를 받을 때 보낸 본문 */
    creates: [],
    /** 저장소에 올라온 파일. 열쇠마다 { contentType, body } */
    objects: new Map(),
    completes: [],
    mediaDeletes: [],
    flags: [],
    gears: [],
    /** 좌표 후기 남기기와 후기 ID로 고치기, 지우기에 보낸 본문 */
    posts: [],
    updates: [],
    removals: [],
    /** 근처 후기를 물은 쿼리 */
    nearbyQueries: [],
    placed: placed.map((item, index) => ({
      reportId: 9000 + index,
      createdAt: new Date(Date.UTC(2026, 10, 20, 12, 0, 0) - index * 3600_000).toISOString(),
      conditions: [],
      text: null,
      media: [],
      spotId: null,
      spotTitle: null,
      areaName: null,
      locationPublic: false,
      latitude: null,
      longitude: null,
      distanceKm: null,
      ...item,
    })),
    /** 사진 요약을 물은 명소 번호들. 요청마다 하나 */
    summaryQueries: [],
    /** 프로필을 받은 요청 */
    profileGets: [],
    /** 저장소에 올리기를 받은 횟수 */
    storagePuts: 0,
    holdUploads() {
      if (!uploadGate) uploadGate = new Promise((resolve) => (openGate = resolve))
    },
    releaseUploads() {
      openGate?.()
      uploadGate = null
      openGate = null
    },
  }
  /** `own`을 처음 물었을 때 한 번만 채운다. 지운 뒤에 다시 채우면 지운 후기가 되살아난다 */
  let ownSeeded = false
  let adjacentSeeded = false
  const seeded = (spotId) =>
    seed.map((item, index) => ({ reportId: index + 1, spotId, conditions: [], text: null, media: [], mine: false, ...item }))
  const cors = {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-allow-methods": "GET, PUT, POST, DELETE, OPTIONS",
  }
  const storageCors = {
    "access-control-allow-origin": origin,
    "access-control-allow-headers": "content-type",
    "access-control-allow-methods": "GET, PUT, HEAD",
  }
  const reply = (route, status, body) =>
    route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) })
  const ok = (route, data) => reply(route, 200, { success: true, status: 200, message: "scenarios", data })
  const mediaShape = (media) => {
    const { key, thumbKey, status, size, thumbSize, reportId, ...shape } = media
    return shape
  }
  // 남의 후기에서는 보이는 것만, 글은 보이는 사진이 있고 가려진 것이 없을 때만 준다(서버와 같다)
  const shape = ({ reportId, nightDate, nickname: name, outcome, conditions, text = null, media = [], memberId, moon, spotId, spotName, createdAt }, mine) => {
    const ready = media.filter((item) => item.status !== "PENDING")
    const visible = mine ? ready : ready.filter((item) => !item.hidden)
    const anyHidden = ready.some((item) => item.hidden)
    return {
      reportId,
      nightDate,
      ...(spotId !== undefined ? { spotId, spotName: spotName ?? null } : {}),
      ...(memberId !== undefined ? { memberId, moon } : {}),
      nickname: name,
      outcome,
      conditions,
      text: mine || (visible.length > 0 && !anyHidden) ? text : null,
      media: visible.map(mediaShape),
      ...(createdAt !== undefined ? { createdAt } : {}),
    }
  }
  const allMedia = () => server.reports.flatMap((report) => report.media ?? [])
  // 자리가 함께 있는 후기. 위치를 공개하지 않은 남의 후기에는 좌표를 싣지 않는다
  const placedShape = (report, mine, distanceKm = null) => ({
    ...shape(report, mine),
    createdAt: report.createdAt,
    spotId: report.spotId ?? null,
    spotTitle: report.spotTitle ?? null,
    areaName: report.spotId ? null : (report.areaName ?? null),
    locationPublic: report.spotId ? true : Boolean(report.locationPublic),
    latitude: mine || report.spotId || report.locationPublic ? (report.latitude ?? null) : null,
    longitude: mine || report.spotId || report.locationPublic ? (report.longitude ?? null) : null,
    distanceKm,
    mine,
  })
  const inKorea = (lat, lon) => lat >= 33 && lat <= 39 && lon >= 124 && lon <= 132
  const roughKm = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lon - b.lon) * 88)
  const page20 = (list, page) => ({ items: list.slice(page * 20, page * 20 + 20), hasNext: list.length > page * 20 + 20 })

  const setup = async (context) => {
    await context.route(/\/api\/v1\/members\/\d+\/profile(\?.*)?$/, (route) => {
      const request = route.request()
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      const url = new URL(request.url())
      const memberId = Number(url.pathname.match(/members\/(\d+)\/profile/)[1])
      server.profileGets.push({ memberId, page: Number(url.searchParams.get("page") ?? 0) })
      const profile = profiles[memberId]
      if (!profile) return reply(route, 404, { success: false, status: 404, message: "프로필을 찾을 수 없습니다." })
      const page = Number(url.searchParams.get("page") ?? 0)
      const all = profile.reports.map((item, index) => ({
        reportId: 700 + index,
        conditions: [],
        text: null,
        media: [],
        memberId,
        nickname: profile.nickname,
        moon: profile.moon,
        ...item,
        spotId: item.spotId === "listed" ? lastSpot : (item.spotId ?? null),
        spotName: item.spotName ?? null,
      }))
      const slice = all.slice(page * pageSize, (page + 1) * pageSize)
      return ok(route, {
        memberId,
        nickname: profile.nickname,
        moon: profile.moon,
        nights: profile.nights,
        photos: profile.photos,
        page,
        size: pageSize,
        hasNext: (page + 1) * pageSize < all.length,
        reports: slice.map((item) => shape(item, false)),
      })
    })
    await context.route(/\/api\/v1\/spots\/\d+\/reports(\/[^/?]+)?(\?.*)?$/, (route) => {
      const request = route.request()
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      const [, spot, night] = new URL(request.url()).pathname.match(/\/spots\/(\d+)\/reports(?:\/([^/]+))?/)
      const spotId = Number(spot)
      lastSpot = spotId
      const loggedIn = Boolean(request.headers()["authorization"])
      if (ownSeed.length > 0 && !ownSeeded) {
        ownSeeded = true
        for (const item of ownSeed) server.reports.push({ reportId: nextId++, spotId, nickname, conditions: [], text: null, media: [], seededOwn: true, ...item })
      }
      if (adjacentSeed.length > 0 && !adjacentSeeded) {
        adjacentSeeded = true
        adjacentSeed.forEach((item, index) => {
          const { mine, ...fields } = item
          const base = { spotId: null, nearSpot: spotId, locationPublic: true, conditions: [], text: null, media: [], createdAt: now().toISOString(), ...fields }
          if (mine) server.reports.push({ reportId: nextId++, nickname, memberId: 1, moon: "HALF", ...base })
          else server.placed.push({ reportId: 9500 + index, moon: "HALF", ...base })
        })
      }
      const own = server.reports.filter((item) => item.spotId === spotId)
      // 명소 바로 옆의 좌표 후기. 위치를 공개했을 때만 이 명소의 후기로 센다
      const next = [...server.reports, ...server.placed].filter((item) => item.spotId === null && item.nearSpot === spotId && item.locationPublic)

      if (request.method() === "GET") {
        const all = [...own, ...seeded(spotId), ...next].sort((a, b) => (a.nightDate === b.nightDate ? b.reportId - a.reportId : a.nightDate < b.nightDate ? 1 : -1))
        const counts = { CLEAR: 0, PARTLY: 0, CLOUDED: 0, NO_ACCESS: 0 }
        for (const item of all) counts[item.outcome] += 1
        return ok(route, {
          spotId,
          total: all.length,
          counts,
          recent: all.slice(0, 20).map((item) => shape(item, false)),
          mine: loggedIn ? own.map((item) => shape(item, true)) : [],
        })
      }
      if (!loggedIn) return reply(route, 401, { success: false, status: 401, message: "인증이 필요합니다." })
      if (request.method() === "PUT") {
        const body = request.postDataJSON()
        server.puts.push({ spotId, nightDate: night, ...body })
        const order = ["STREETLIGHTS", "MANY_CARS", "ICY_ROAD", "RESTROOM_LOCKED"]
        const conditions = order.filter((value) => (body.conditions ?? []).includes(value))
        const text = body.text?.trim() ? body.text.trim() : null
        let report = own.find((item) => item.nightDate === night)
        if (report) Object.assign(report, { outcome: body.outcome, conditions, text })
        else {
          report = { reportId: nextId++, spotId, nightDate: night, nickname, outcome: body.outcome, conditions, text, media: [], createdAt: now().toISOString() }
          server.reports.push(report)
        }
        return ok(route, shape(report, true))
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

    // 업로드 주소 받기. 그 밤의 내 후기가 있어야 하고, 후기 하나에 20개까지다
    await context.route(/\/api\/v1\/spots\/\d+\/reports\/[^/]+\/media$/, (route) => {
      const request = route.request()
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      if (!request.headers()["authorization"]) return reply(route, 401, { success: false, status: 401, message: "인증이 필요합니다." })
      const [, spot, night] = new URL(request.url()).pathname.match(/\/spots\/(\d+)\/reports\/([^/]+)\/media/)
      const report = server.reports.find((item) => item.spotId === Number(spot) && item.nightDate === night)
      if (!report) return reply(route, 404, { success: false, status: 404, message: "그 밤에 남긴 후기가 없습니다." })
      if (report.media.length >= 20) {
        return reply(route, 400, { success: false, status: 400, message: "후기 하나에 사진과 영상을 합쳐 20개까지 붙일 수 있습니다." })
      }
      const body = request.postDataJSON()
      server.creates.push({ spotId: Number(spot), nightDate: night, ...body })
      const mediaId = nextMedia++
      const extension = body.kind === "PHOTO" ? "jpg" : body.contentType === "video/quicktime" ? "mov" : "mp4"
      const key = `reports/${report.reportId}/${mediaId}.${extension}`
      const thumbKey = `reports/${report.reportId}/${mediaId}-s.jpg`
      const gear = body.gearSetId ? server.gears.find((item) => item.gearSetId === body.gearSetId) : null
      report.media.push({
        mediaId,
        reportId: report.reportId,
        kind: body.kind,
        url: `https://img.fake-r2.test/${key}`,
        thumbUrl: `https://img.fake-r2.test/${thumbKey}`,
        contentType: body.contentType,
        width: body.width,
        height: body.height,
        durationSeconds: body.durationSeconds ?? null,
        shot: body.shot ? { camera: null, lens: null, iso: null, exposureSeconds: null, fNumber: null, focalLengthMm: null, ...body.shot } : null,
        gear: gear ? { name: gear.name, body: gear.body, lens: gear.lens, extras: gear.extras } : null,
        hidden: false,
        status: "PENDING",
        key,
        thumbKey,
        size: body.size,
        thumbSize: body.thumbSize,
      })
      return ok(route, {
        mediaId,
        uploadUrl: `https://upload.fake-r2.test/${key}?signature=scenarios`,
        contentType: body.contentType,
        thumbUploadUrl: `https://upload.fake-r2.test/${thumbKey}?signature=scenarios`,
        expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      })
    })

    // 저장소. 올리면 담아 두고, 읽으면 담아 둔 것(없으면 seedImage)으로 답한다
    await context.route(/^https:\/\/upload\.fake-r2\.test\//, async (route) => {
      const request = route.request()
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: storageCors })
      server.storagePuts += 1
      if (uploadGate) await uploadGate
      if (uploadsToFail > 0) {
        uploadsToFail -= 1
        return route.fulfill({ status: 500, headers: storageCors, body: "" })
      }
      const key = new URL(request.url()).pathname.slice(1)
      server.objects.set(key, {
        contentType: request.headers()["content-type"],
        body: request.postDataBuffer() ?? Buffer.alloc(0),
        credentials: Boolean(request.headers()["cookie"] || request.headers()["authorization"]),
      })
      return route.fulfill({ status: 200, headers: storageCors, body: "" })
    })
    await context.route(/^https:\/\/img\.fake-r2\.test\//, (route) => {
      const key = new URL(route.request().url()).pathname.slice(1)
      const stored = server.objects.get(key)
      if (stored) return route.fulfill({ status: 200, contentType: stored.contentType, headers: storageCors, body: stored.body })
      if (seedImage) return route.fulfill({ status: 200, contentType: "image/jpeg", headers: storageCors, body: seedImage })
      return route.fulfill({ status: 404, headers: storageCors, body: "" })
    })

    await context.route(/\/api\/v1\/media\/\d+(\/[a-z]+)?$/, (route) => {
      const request = route.request()
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      if (!request.headers()["authorization"]) return reply(route, 401, { success: false, status: 401, message: "인증이 필요합니다." })
      const [, id, action] = new URL(request.url()).pathname.match(/\/media\/(\d+)(?:\/([a-z]+))?/)
      const mediaId = Number(id)
      const media = allMedia().find((item) => item.mediaId === mediaId)
      const seededMedia = seed.flatMap((item) => item.media ?? []).find((item) => item.mediaId === mediaId)

      if (action === "flags") {
        if (!media && !seededMedia) return reply(route, 404, { success: false, status: 404, message: "사진이나 영상을 찾을 수 없습니다." })
        if (media) return reply(route, 400, { success: false, status: 400, message: "내가 올린 사진은 신고할 수 없습니다." })
        if (server.flags.some((flag) => flag.mediaId === mediaId)) {
          return reply(route, 409, { success: false, status: 409, message: "이미 신고한 사진입니다." })
        }
        server.flags.push({ mediaId, ...request.postDataJSON() })
        return reply(route, 200, { success: true, status: 200, message: "scenarios" })
      }
      if (!media) return reply(route, 404, { success: false, status: 404, message: "사진이나 영상을 찾을 수 없습니다." })
      if (action === "complete") {
        server.completes.push(mediaId)
        const main = server.objects.get(media.key)
        const thumb = server.objects.get(media.thumbKey)
        if (!main || !thumb) return reply(route, 400, { success: false, status: 400, message: "파일이 아직 올라가지 않았습니다." })
        if (main.body.length !== media.size || thumb.body.length !== media.thumbSize || main.contentType !== media.contentType) {
          return reply(route, 400, { success: false, status: 400, message: "올라간 파일이 알려 준 크기나 형식과 다릅니다." })
        }
        media.status = "READY"
        return ok(route, mediaShape(media))
      }
      if (request.method() === "DELETE") {
        server.mediaDeletes.push(mediaId)
        for (const report of server.reports) report.media = report.media.filter((item) => item.mediaId !== mediaId)
        return reply(route, 200, { success: true, status: 200, message: "scenarios" })
      }
      return reply(route, 405, { success: false, status: 405, message: "scenarios" })
    })

    // 좌표 후기, 후기 ID로 고치기와 지우기, 근처, 전국, 지도 레이어
    await context.route(/\/api\/v1\/reports(\/[^?]*)?(\?.*)?$/, (route) => {
      const request = route.request()
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      const url = new URL(request.url())
      const rest = url.pathname.replace(/^.*\/api\/v1\/reports/, "")
      const loggedIn = Boolean(request.headers()["authorization"])
      const coordinate = server.reports.filter((item) => item.spotId === null)
      const page = Number(url.searchParams.get("page") ?? 0)

      if (request.method() === "GET" && rest === "/photos/summary") {
        const spotIds = (url.searchParams.get("spotIds") ?? "").split(",").filter(Boolean).map(Number)
        server.summaryQueries.push(spotIds)
        if (failSummary) return reply(route, 500, { success: false, status: 500, message: "scenarios" })
        if (spotIds.length < 1 || spotIds.length > 50) return reply(route, 400, { success: false, status: 400, message: "명소는 1~50개를 보내 주세요." })
        const spots = spotIds
          .filter((spotId) => photos[spotId]?.count > 0)
          .map((spotId) => {
            const { count, nicknames = ["별지기"] } = photos[spotId]
            const latest = Array.from({ length: Math.min(5, count) }, (_, index) => ({
              mediaId: spotId * 100 + index,
              reportId: spotId * 10 + index,
              url: `https://img.fake-r2.test/summary/${spotId}/${index}.jpg`,
              thumbUrl: `https://img.fake-r2.test/summary/${spotId}/${index}-s.jpg`,
              width: 2048,
              height: 1365,
              nickname: nicknames[index % nicknames.length],
              nightDate: "2026-11-27",
            }))
            return { spotId, photoCount: count, latest }
          })
        return ok(route, { spots })
      }
      if (request.method() === "GET" && rest === "/nearby") {
        const query = Object.fromEntries(url.searchParams)
        server.nearbyQueries.push(query)
        const spotId = query.spotId ? Number(query.spotId) : null
        const center = query.lat ? { lat: Number(query.lat), lon: Number(query.lon) } : null
        const others = [
          ...coordinate.map((item) => ({ report: item, mine: loggedIn })),
          ...server.placed.filter((item) => item.spotId === null || item.spotId !== spotId).map((item) => ({ report: item, mine: false })),
        ]
        const list = others.map(({ report, mine }) =>
          placedShape(report, mine, report.distanceKm ?? (center && report.latitude ? Math.max(1, Math.ceil(roughKm(center, { lat: report.latitude, lon: report.longitude }))) : 1)),
        )
        const { items, hasNext } = page20(list, page)
        return ok(route, { latitude: center?.lat ?? 37.6, longitude: center?.lon ?? 128.7, radiusKm: Number(query.radiusKm ?? 5), spotId, here: [], nearby: items, page, hasNext })
      }
      if (request.method() === "GET" && rest === "/recent") {
        const list = [
          ...coordinate.map((item) => ({ report: item, mine: loggedIn })),
          ...server.placed.map((item) => ({ report: item, mine: false })),
        ]
          .sort((a, b) => (a.report.createdAt < b.report.createdAt ? 1 : -1))
          .map(({ report, mine }) => placedShape(report, mine))
        const { items, hasNext } = page20(list, page)
        return ok(route, { page, hasNext, reports: items })
      }
      if (request.method() === "GET" && rest === "/map") {
        const points = [...reportMap.points]
        const areas = [...reportMap.areas]
        for (const item of coordinate) {
          if (item.locationPublic) points.push({ spotId: null, spotTitle: null, latitude: item.latitude, longitude: item.longitude, count: 1 })
          else areas.push({ areaName: item.areaName, latitude: Math.round(item.latitude * 50) / 50, longitude: Math.round(item.longitude * 50) / 50, count: 1 })
        }
        return ok(route, { points, areas })
      }

      // 후기 하나. 로그인하지 않아도 되고, 내 후기에는 위치를 밝히지 않았어도 좌표가 온다
      const single = rest.match(/^\/(\d+)$/)
      if (request.method() === "GET" && single) {
        const id = Number(single[1])
        const own = server.reports.find((item) => item.reportId === id)
        const found = own ?? server.placed.find((item) => item.reportId === id)
        if (!found) return reply(route, 404, { success: false, status: 404, message: "없는 후기입니다." })
        return ok(route, placedShape(found, Boolean(own) && loggedIn))
      }
      if (!loggedIn) return reply(route, 401, { success: false, status: 401, message: "인증이 필요합니다." })
      if (request.method() === "POST" && rest === "") {
        const body = request.postDataJSON()
        server.posts.push(body)
        if (!inKorea(body.latitude, body.longitude)) return reply(route, 400, { success: false, status: 400, message: "지금은 한국 안의 위치만 볼 수 있습니다." })
        const order = ["STREETLIGHTS", "MANY_CARS", "ICY_ROAD", "RESTROOM_LOCKED"]
        const fields = {
          outcome: body.outcome,
          conditions: order.filter((value) => (body.conditions ?? []).includes(value)),
          text: body.text?.trim() ? body.text.trim() : null,
          latitude: body.latitude,
          longitude: body.longitude,
          locationPublic: Boolean(body.locationPublic),
        }
        // 같은 밤 1km 안에 남긴 내 좌표 후기는 고쳐 쓴다
        const same = coordinate.find((item) => item.nightDate === body.nightDate && roughKm(item, { lat: body.latitude, lon: body.longitude }) <= 1)
        if (same) {
          Object.assign(same, fields)
          return ok(route, placedShape(same, true))
        }
        if (server.posts.filter((post) => post.created).length >= dailyLimit) {
          return reply(route, 429, { success: false, status: 429, message: "좌표 후기는 하루 10개까지 남길 수 있습니다." })
        }
        server.posts[server.posts.length - 1].created = true
        const report = { reportId: nextId++, spotId: null, nightDate: body.nightDate, nickname, media: [], areaName, createdAt: now().toISOString(), ...fields }
        server.reports.push(report)
        return ok(route, placedShape(report, true))
      }
      const match = rest.match(/^\/(\d+)(\/media)?$/)
      if (!match) return reply(route, 404, { success: false, status: 404, message: "scenarios" })
      const reportId = Number(match[1])
      const report = server.reports.find((item) => item.reportId === reportId)
      if (!report) {
        const theirs = server.placed.some((item) => item.reportId === reportId)
        return reply(route, theirs ? 403 : 404, { success: false, status: theirs ? 403 : 404, message: theirs ? "다른 사람의 후기입니다." : "없는 후기입니다." })
      }
      if (match[2]) {
        // 후기 ID로 업로드 주소 받기. 명소의 밤으로 받는 주소와 같은 일을 한다
        if (report.media.length >= 20) {
          return reply(route, 400, { success: false, status: 400, message: "후기 하나에 사진과 영상을 합쳐 20개까지 붙일 수 있습니다." })
        }
        const body = request.postDataJSON()
        server.creates.push({ reportId, ...body })
        const mediaId = nextMedia++
        const key = `reports/${reportId}/${mediaId}.jpg`
        const thumbKey = `reports/${reportId}/${mediaId}-s.jpg`
        report.media.push({
          mediaId, reportId, kind: body.kind, url: `https://img.fake-r2.test/${key}`, thumbUrl: `https://img.fake-r2.test/${thumbKey}`,
          contentType: body.contentType, width: body.width, height: body.height, durationSeconds: body.durationSeconds ?? null,
          shot: null, gear: null, hidden: false, status: "PENDING", key, thumbKey, size: body.size, thumbSize: body.thumbSize,
        })
        return ok(route, {
          mediaId,
          uploadUrl: `https://upload.fake-r2.test/${key}?signature=scenarios`,
          contentType: body.contentType,
          thumbUploadUrl: `https://upload.fake-r2.test/${thumbKey}?signature=scenarios`,
          expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
        })
      }
      if (request.method() === "PUT") {
        const body = request.postDataJSON()
        server.updates.push({ reportId, ...body })
        if (report.spotId && ("latitude" in body || "locationPublic" in body)) {
          return reply(route, 400, { success: false, status: 400, message: "명소 후기의 위치는 바꿀 수 없습니다." })
        }
        if ("latitude" in body && !inKorea(body.latitude, body.longitude)) {
          return reply(route, 400, { success: false, status: 400, message: "지금은 한국 안의 위치만 볼 수 있습니다." })
        }
        Object.assign(report, {
          outcome: body.outcome,
          conditions: body.conditions ?? [],
          text: body.text?.trim() ? body.text.trim() : null,
          ...("locationPublic" in body ? { locationPublic: body.locationPublic } : {}),
          ...("latitude" in body ? { latitude: body.latitude, longitude: body.longitude } : {}),
        })
        return ok(route, placedShape(report, true))
      }
      if (request.method() === "DELETE") {
        server.removals.push(reportId)
        server.reports.splice(server.reports.indexOf(report), 1)
        return reply(route, 200, { success: true, status: 200, message: "scenarios" })
      }
      return reply(route, 405, { success: false, status: 405, message: "scenarios" })
    })

    await context.route(/\/api\/v1\/members\/me\/gear-sets(\/\d+)?$/, (route) => {
      const request = route.request()
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      if (!request.headers()["authorization"]) return reply(route, 401, { success: false, status: 401, message: "인증이 필요합니다." })
      const id = Number(new URL(request.url()).pathname.match(/gear-sets\/(\d+)/)?.[1] ?? 0)
      const clean = (value) => (typeof value === "string" && value.trim() ? value.trim() : null)
      if (request.method() === "GET") return ok(route, server.gears)
      if (request.method() === "POST" || request.method() === "PUT") {
        const body = request.postDataJSON()
        const gear = { name: clean(body.name), body: clean(body.body), lens: clean(body.lens), extras: clean(body.extras) }
        if (!gear.name) return reply(route, 400, { success: false, status: 400, message: "유효성 검사에 실패하였습니다." })
        if (request.method() === "POST") {
          const created = { gearSetId: nextGear++, ...gear }
          server.gears.push(created)
          return ok(route, created)
        }
        const existing = server.gears.find((item) => item.gearSetId === id)
        if (!existing) return reply(route, 404, { success: false, status: 404, message: "장비 묶음을 찾을 수 없습니다." })
        Object.assign(existing, gear)
        return ok(route, existing)
      }
      if (request.method() === "DELETE") {
        const index = server.gears.findIndex((item) => item.gearSetId === id)
        if (index < 0) return reply(route, 404, { success: false, status: 404, message: "장비 묶음을 찾을 수 없습니다." })
        server.gears.splice(index, 1)
        return reply(route, 200, { success: true, status: 200, message: "scenarios" })
      }
      return reply(route, 405, { success: false, status: 405, message: "scenarios" })
    })
  }
  return { server, setup }
}
