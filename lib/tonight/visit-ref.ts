/**
 * 다른 서비스가 건넨 링크로 들어온 방문을 백엔드에 한 번 알린다. MCP 서버가 나눠 주는 주소는
 * `/s/12/2026-12-19?ref=mcp`, `/at/37.6263,128.7394?ref=mcp`, `/?ref=mcp` 꼴이다. Vercel Analytics 무료 요금제는
 * 쿼리 매개변수별로 방문을 나눠 주지 않아서 브라우저가 직접 센다.
 *
 * 주소창의 `ref`는 건드리지 않는다. 한 탭에서 같은 출처는 한 번만 센다(`sessionStorage`), 새로 고쳐도 다시 세지 않는다.
 */
export const VISIT_SOURCES = ["mcp"] as const
export type VisitSource = (typeof VISIT_SOURCES)[number]
export type VisitLanding = "SPOT" | "PLACE" | "HOME"

export const VISIT_SENT_KEY_PREFIX = "bb.visitRef."

type Store = Pick<Storage, "getItem" | "setItem">

/** 검색 문자열의 `ref`가 허용한 출처이면 그 출처. 아니면 null */
export function visitSource(search: string): VisitSource | null {
  const value = new URLSearchParams(search).get("ref")?.trim().toLowerCase()
  return VISIT_SOURCES.find((source) => source === value) ?? null
}

/** 처음 열린 경로가 어느 화면인지. `/s/...`는 명소, `/at/...`는 좌표 장소, 나머지는 홈 */
export function visitLanding(pathname: string): VisitLanding {
  if (/^\/s(\/|$)/.test(pathname)) return "SPOT"
  if (/^\/at(\/|$)/.test(pathname)) return "PLACE"
  return "HOME"
}

/** 이 탭에서 이 출처를 아직 알리지 않았으면 true를 돌려주고 알렸다고 적는다. 저장소를 못 쓰면 한 번 알리는 쪽을 택한다 */
export function claimVisit(session: Store | null, source: VisitSource): boolean {
  if (!session) return true
  const key = VISIT_SENT_KEY_PREFIX + source
  try {
    if (session.getItem(key) === "1") return false
    session.setItem(key, "1")
  } catch {
    // 저장소를 못 쓰면 막지 못한 채 한 번 알린다
  }
  return true
}

export function visitBody(search: string, pathname: string): { source: VisitSource; landing: VisitLanding } | null {
  const source = visitSource(search)
  return source ? { source, landing: visitLanding(pathname) } : null
}
