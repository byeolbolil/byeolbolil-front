/**
 * 화면 안에서 일어난 일을 이름으로 백엔드에 센다(`POST /api/v1/events`, 백엔드 docs/API.md "화면에서 일어난 일 세기").
 * 몇 번 눌렀는지가 아니라 몇 번의 방문에서 일어났는지를 보려는 것이라, 한 탭에서 같은 이름은 한 번만 보낸다(`sessionStorage`).
 *
 * 보내는 것은 이름 하나뿐이고 쿠키도 싣지 않는다. 앱의 API 클라이언트는 401에 토큰 재발급으로 반응하므로 쓰지 않는다.
 * 무엇이 실패해도 화면에는 아무 일도 없다.
 */
import { claimOnce, sendCount, type Store } from "./visit-ref"

export const USAGE_EVENTS = [
  "PLACE_OPEN",
  "NIGHT_CHANGE",
  "DIRECTIONS",
  "SHARE",
  "SAVE",
  "ALERT_ON",
  "NEXT_NIGHT",
  "LOGIN_OPEN",
  "SIGNUP_DONE",
] as const
export type UsageEvent = (typeof USAGE_EVENTS)[number]

export const EVENT_SENT_KEY_PREFIX = "bb.event."

/** 이 탭에서 이 이름을 아직 보내지 않았으면 true를 돌려주고 보냈다고 적는다 */
export function claimEvent(session: Store | null, name: UsageEvent): boolean {
  return claimOnce(session, EVENT_SENT_KEY_PREFIX + name)
}

/** 카카오맵 길찾기 링크인지. 장소 카드, 체험 시설, 더 어두운 곳 찾기의 길찾기가 모두 이 주소다 */
export function isDirectionsHref(href: string | null | undefined): boolean {
  return typeof href === "string" && href.startsWith("https://map.kakao.com/link/to/")
}

function sessionStore(): Store | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

/** 이 탭에서 처음 일어난 일이면 백엔드에 알린다. 던지지 않는다 */
export function reportEvent(name: UsageEvent, session: Store | null = typeof window === "undefined" ? null : sessionStore()): void {
  try {
    if (typeof window === "undefined") return
    if (!claimEvent(session, name)) return
    sendCount("/api/v1/events", { name })
  } catch {
    // 세지 못해도 화면에는 영향이 없다
  }
}
