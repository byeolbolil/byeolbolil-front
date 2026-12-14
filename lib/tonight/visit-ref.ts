/**
 * 다른 서비스가 건넨 링크로 들어온 방문을 백엔드에 한 번 알린다. MCP 서버가 나눠 주는 주소는
 * `/s/12/2026-12-19?ref=mcp`, `/at/37.6263,128.7394?ref=mcp`, `/?ref=mcp` 꼴이다. 공유 버튼이 만드는 주소에는 `ref=share`를,
 * 직접 올리는 글과 카드의 링크에는 올린 곳의 이름을 붙인다. Vercel Analytics 무료 요금제는 쿼리 매개변수별로 방문을 나눠
 * 주지 않아서 브라우저가 직접 센다. 받는 출처는 백엔드의 `VisitSource`와 같다(백엔드 docs/API.md "방문 하나 세기").
 *
 * 들어온 주소의 `ref`는 그대로 둔다. 화면 안에서 다른 장소나 밤으로 옮겨 주소창이 바뀔 때 뗀다(`addressWithoutRef`).
 * 한 탭에서 같은 출처는 한 번만 센다(`sessionStorage`), 새로 고쳐도 다시 세지 않는다.
 */
export const VISIT_SOURCES = ["mcp", "share", "kakao", "insta", "threads", "naver", "cafe"] as const
export type VisitSource = (typeof VISIT_SOURCES)[number]
export type VisitLanding = "SPOT" | "PLACE" | "HOME"

export const VISIT_SENT_KEY_PREFIX = "bb.visitRef."

export type Store = Pick<Storage, "getItem" | "setItem">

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

/** 이 탭에서 이 키를 아직 쓰지 않았으면 true를 돌려주고 썼다고 적는다. 저장소를 못 쓰면 한 번 알리는 쪽을 택한다 */
export function claimOnce(session: Store | null, key: string): boolean {
  if (!session) return true
  try {
    if (session.getItem(key) === "1") return false
    session.setItem(key, "1")
  } catch {
    // 저장소를 못 쓰면 막지 못한 채 한 번 알린다
  }
  return true
}

/** 이 탭에서 이 출처를 아직 알리지 않았으면 true를 돌려주고 알렸다고 적는다 */
export function claimVisit(session: Store | null, source: VisitSource): boolean {
  return claimOnce(session, VISIT_SENT_KEY_PREFIX + source)
}

export function visitBody(search: string, pathname: string): { source: VisitSource; landing: VisitLanding } | null {
  const source = visitSource(search)
  return source ? { source, landing: visitLanding(pathname) } : null
}

/**
 * 주소창을 다른 경로로 바꿀 때의 검색 문자열. 들어온 링크의 출처(`ref`)는 그 링크로 연 화면의 것이라 떼고, 나머지는 둔다.
 * 그 뒤에 주소창을 복사해 보내도 처음 링크의 출처로 세지 않게 하려는 것이다.
 */
export function addressWithoutRef(search: string): string {
  const params = new URLSearchParams(search)
  if (!params.has("ref")) return search
  params.delete("ref")
  const rest = params.toString()
  return rest ? `?${rest}` : ""
}

/** 세는 요청을 보낸다. 응답은 보지 않고, 쿠키를 싣지 않으며, 탭을 닫는 중에도 나가게 `keepalive`로 보낸다 */
export function sendCount(path: string, body: unknown): void {
  const base = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"
  fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
    credentials: "omit",
  }).catch(() => {})
}
