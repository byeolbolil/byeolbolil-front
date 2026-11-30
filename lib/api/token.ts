/**
 * 액세스 토큰(JWT)의 만료 시각(ms). 읽을 수 없으면 null이다.
 * 서명은 확인하지 않는다. 다시 받을 때가 됐는지만 본다.
 */
export function tokenExpiresAt(token: string): number | null {
  const payload = token.split(".")[1]
  if (!payload) return null
  try {
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/")
    const claims = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="))) as { exp?: unknown }
    return typeof claims.exp === "number" && Number.isFinite(claims.exp) ? claims.exp * 1000 : null
  } catch {
    return null
  }
}

/** 요청이 서버에 닿기 전에 만료될 토큰도 만료된 것으로 본다(ms). 기기 시계가 조금 어긋난 것도 여기서 덮는다 */
export const TOKEN_EXPIRY_MARGIN_MS = 30_000

/**
 * 보내기 전에 다시 받아야 하는 토큰인지. 만료 시각을 읽을 수 없는 토큰은 그대로 보낸다(서버가 판단한다).
 *
 * 서버는 로그인 없이도 볼 수 있는 API에 만료된 토큰이 오면 401이 아니라 로그인하지 않은 사람으로 답한다. 그러면 재발급이
 * 일어나지 않아 후기의 `mine`이 모두 false로 오고, 내 후기에 수정과 삭제가 보이지 않았다. 그래서 만료를 먼저 알아챈다.
 */
export function isTokenStale(token: string, now: number, marginMs = TOKEN_EXPIRY_MARGIN_MS): boolean {
  const expiresAt = tokenExpiresAt(token)
  return expiresAt !== null && expiresAt - now <= marginMs
}
