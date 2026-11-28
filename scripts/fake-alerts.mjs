/**
 * 푸시 구독과 좋은 밤 알림 설정 API(백엔드 저장소 docs/API.md "좋은 밤 알림")를 브라우저 안에서 흉내 낸다.
 * 알림은 사람이 켜는 것이라 녹화본으로 틀 수 없다(api-tape.mjs의 NOT_TAPED).
 *
 * `device`를 주면 브라우저의 서비스 워커와 PushManager도 흉내 낸다. 실제 구독은 브라우저 회사의 푸시 서버에 묻게 되므로
 * 시나리오에서는 하지 않는다. 알림 권한은 창을 만들 때 미리 준다(`permissions: ["notifications"]`).
 * - `ready`: 안드로이드 크롬처럼 바로 구독할 수 있다
 * - `iphone-tab`: 홈 화면에 추가하지 않은 아이폰 사파리. PushManager가 없다
 *
 * @param {{ origin: string, device?: "ready" | "iphone-tab" | null }} options
 */
export function fakeAlerts({ origin, device = null }) {
  const server = {
    settings: { enabled: false, minLevel: "GOOD", minClearHours: 3, preferBefore: "02:00" },
    devices: [],
    registers: [],
    deletes: [],
    puts: [],
    keyRequests: 0,
  }
  const cors = {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-allow-methods": "GET, PUT, DELETE, OPTIONS",
  }
  const reply = (route, status, body) =>
    route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) })
  const ok = (route, data) => reply(route, 200, { success: true, status: 200, message: "scenarios", data })
  const settings = () => ({ ...server.settings, devices: server.devices.length })

  const setup = async (context) => {
    await context.route("**/api/v1/push/key", (route) => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      server.keyRequests += 1
      return ok(route, { publicKey: "BDaFzzJ0iulXEi7ADj4bfzX2wNVniLr-v5qZv3gR3B41czBa_3UFjETDDnyqiexryMuMI6RoAtdDYlsU6bje-wI" })
    })
    await context.route("**/api/v1/push/subscriptions", (route) => {
      const request = route.request()
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      if (!request.headers()["authorization"]) return reply(route, 401, { success: false, status: 401, message: "인증이 필요합니다." })
      const body = request.postDataJSON()
      if (request.method() === "PUT") {
        server.registers.push(body)
        if (!server.devices.includes(body.endpoint)) server.devices.push(body.endpoint)
      } else {
        server.deletes.push(body.endpoint)
        server.devices = server.devices.filter((endpoint) => endpoint !== body.endpoint)
      }
      return reply(route, 200, { success: true, status: 200, message: "scenarios" })
    })
    await context.route("**/api/v1/alerts/settings", (route) => {
      const request = route.request()
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
      if (!request.headers()["authorization"]) return reply(route, 401, { success: false, status: 401, message: "인증이 필요합니다." })
      if (request.method() === "PUT") {
        const body = request.postDataJSON()
        server.puts.push(body)
        server.settings = {
          enabled: body.enabled,
          minLevel: body.minLevel ?? "GOOD",
          minClearHours: body.minClearHours ?? 3,
          preferBefore: body.preferBefore ?? "02:00",
        }
      }
      return ok(route, settings())
    })
    if (device) await context.addInitScript(fakeDevice, device)
  }
  return { server, setup }
}

/** 브라우저 안에서 돈다. 구독은 localStorage에 남겨 새로 고쳐도 같은 기기로 보이게 한다 */
function fakeDevice(kind) {
  // 시나리오는 빈 페이지(about:blank)를 먼저 여는데, 그곳에서는 localStorage를 읽을 수 없다
  if (location.protocol === "about:") return
  const KEY = "scenarios.push"
  window.__push = { subscribes: 0, unsubscribes: 0, registers: 0 }
  if (kind === "iphone-tab") {
    const define = (name, value) => Object.defineProperty(navigator, name, { get: () => value, configurable: true })
    define("userAgent", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1")
    define("platform", "iPhone")
    delete window.PushManager
    return
  }
  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? "null")
    } catch {
      return null
    }
  }
  const subscriptionOf = (json) =>
    json && {
      endpoint: json.endpoint,
      toJSON: () => ({ endpoint: json.endpoint, expirationTime: null, keys: json.keys }),
      unsubscribe: async () => {
        window.__push.unsubscribes += 1
        localStorage.removeItem(KEY)
        return true
      },
    }
  const pushManager = {
    getSubscription: async () => subscriptionOf(read()),
    subscribe: async () => {
      window.__push.subscribes += 1
      const json = {
        endpoint: `https://fcm.googleapis.com/fcm/send/scenarios-${Date.now()}`,
        keys: { p256dh: "BKVrFODU5O8JZke-y1GYr2YndDkiKfgpClYhKUUjMqEhn19Utm3B97Y2AU5pPhB_q9yDlK_JYYyr5ITU2eYBnoY", auth: "BTBZMqHH6r4Tts7J_aSIgg" },
      }
      localStorage.setItem(KEY, JSON.stringify(json))
      return subscriptionOf(json)
    },
  }
  let registered = localStorage.getItem(KEY) !== null
  const registration = { pushManager, scope: `${location.origin}/` }
  const container = {
    getRegistration: async () => (registered ? registration : undefined),
    register: async () => {
      window.__push.registers += 1
      registered = true
      return registration
    },
    get ready() {
      return Promise.resolve(registration)
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    controller: null,
  }
  Object.defineProperty(navigator, "serviceWorker", { get: () => container, configurable: true })
  // 화면 없는 크로미움은 창에 알림 권한을 줘도 Notification.permission이 denied로 남는다(Permissions API는 granted).
  // 창에 준 권한을 Notification이 그대로 말하게 해서, 권한을 미리 준 것으로 권한 창을 지난다
  let permission = "default"
  navigator.permissions
    .query({ name: "notifications" })
    .then((status) => {
      permission = status.state === "prompt" ? "default" : status.state
    })
    .catch(() => {})
  const RealNotification = window.Notification
  const FakeNotification = function Notification(title, options) {
    return new RealNotification(title, options)
  }
  Object.defineProperty(FakeNotification, "permission", { get: () => permission })
  FakeNotification.requestPermission = async () => {
    window.__push.permissionRequests = (window.__push.permissionRequests ?? 0) + 1
    return permission
  }
  window.Notification = FakeNotification
  if (!("PushManager" in window)) window.PushManager = function PushManager() {}
}
