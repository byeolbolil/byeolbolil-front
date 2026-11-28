/**
 * 이 기기의 Web Push 구독. 좋은 밤 알림(백엔드 저장소 docs/API.md "좋은 밤 알림")을 받으려면 서비스 워커를 등록하고
 * 서버의 VAPID 공개키로 구독한 뒤 그 구독을 서버에 등록한다. 알림을 보여 주고 누르면 여는 일은 `public/sw.js`가 한다.
 *
 * 아이폰과 아이패드는 홈 화면에 추가해 연 웹 앱에서만 푸시를 받는다(iOS 16.4부터, WebKit "Web Push for Web Apps on
 * iOS and iPadOS"). 사파리 탭에서는 PushManager가 없으므로 켜기를 눌렀을 때 홈 화면에 추가하는 법을 먼저 알린다.
 */

/** 이 기기에서 알림을 켤 수 있는지. `install`은 홈 화면에 추가하면 되는 경우다 */
export type PushEnvironment = "ready" | "install" | "unsupported"

interface EnvironmentProbe {
  userAgent: string
  platform: string
  maxTouchPoints: number
  /** 홈 화면에 추가해 연 앱인지(display-mode: standalone, 사파리의 navigator.standalone) */
  standalone: boolean
  hasServiceWorker: boolean
  hasPushManager: boolean
  hasNotification: boolean
}

/** 아이폰, 아이패드. iPadOS 13부터는 맥처럼 보이므로 터치로 가린다 */
export function isAppleMobile(probe: Pick<EnvironmentProbe, "userAgent" | "platform" | "maxTouchPoints">): boolean {
  return /iPhone|iPad|iPod/.test(probe.userAgent) || (probe.platform === "MacIntel" && probe.maxTouchPoints > 1)
}

export function pushEnvironmentOf(probe: EnvironmentProbe): PushEnvironment {
  if (isAppleMobile(probe) && !probe.standalone) return "install"
  if (!probe.hasServiceWorker || !probe.hasPushManager || !probe.hasNotification) return "unsupported"
  return "ready"
}

export function pushEnvironment(): PushEnvironment {
  if (typeof window === "undefined") return "unsupported"
  const nav = navigator as Navigator & { standalone?: boolean }
  return pushEnvironmentOf({
    userAgent: nav.userAgent,
    platform: nav.platform,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    standalone: window.matchMedia?.("(display-mode: standalone)").matches === true || nav.standalone === true,
    hasServiceWorker: "serviceWorker" in nav,
    hasPushManager: "PushManager" in window,
    hasNotification: "Notification" in window,
  })
}

/** base64url 문자열을 `applicationServerKey`로 넘길 바이트로 바꾼다 */
export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=")
  const raw = atob(base64)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index)
  return bytes
}

/** 서버에 등록하는 모양. `PushSubscription.toJSON()`에서 필요한 것만 남긴다 */
export interface DeviceSubscription {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

export function toDeviceSubscription(json: PushSubscriptionJSON): DeviceSubscription | null {
  const p256dh = json.keys?.p256dh
  const auth = json.keys?.auth
  if (!json.endpoint || !p256dh || !auth) return null
  return { endpoint: json.endpoint, keys: { p256dh, auth } }
}

/** 서비스 워커가 없으면 등록한다. 개발 서버는 평소에 등록하지 않으므로(`register-service-worker.tsx`) 여기서 처음 등록된다 */
async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/")
  if (!existing) await navigator.serviceWorker.register("/sw.js")
  return navigator.serviceWorker.ready
}

export type SubscribeResult = { kind: "ok"; subscription: DeviceSubscription } | { kind: "denied" } | { kind: "failed" }

/** 권한을 묻고(이미 정했으면 묻지 않는다) 이 기기를 구독한다. 켜기를 누른 때에만 부른다 */
export async function subscribeThisDevice(publicKey: string): Promise<SubscribeResult> {
  const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission
  if (permission !== "granted") return { kind: "denied" }
  try {
    const worker = await registration()
    const current = await worker.pushManager.getSubscription()
    const subscription =
      current ?? (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey) }))
    const device = toDeviceSubscription(subscription.toJSON())
    return device ? { kind: "ok", subscription: device } : { kind: "failed" }
  } catch {
    return { kind: "failed" }
  }
}

/** 이 기기에 지금 있는 구독. 서비스 워커가 없거나 구독하지 않았으면 null이다 */
export async function thisDeviceSubscription(): Promise<DeviceSubscription | null> {
  if (pushEnvironment() !== "ready") return null
  try {
    const worker = await navigator.serviceWorker.getRegistration("/")
    const subscription = await worker?.pushManager.getSubscription()
    return subscription ? toDeviceSubscription(subscription.toJSON()) : null
  } catch {
    return null
  }
}

/** 이 기기의 구독을 브라우저에서도 끊는다. 로그아웃할 때 서버에서 지운 뒤 부른다 */
export async function unsubscribeThisDevice(): Promise<void> {
  try {
    const worker = await navigator.serviceWorker.getRegistration("/")
    const subscription = await worker?.pushManager.getSubscription()
    await subscription?.unsubscribe()
  } catch {
    // 끊지 못해도 서버에서 지웠으므로 알림은 오지 않는다
  }
}
