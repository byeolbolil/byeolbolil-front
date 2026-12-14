/**
 * 계정 메뉴에 적는 "어느 계정으로 가입했는지" 한 줄. 내 정보(`GET /api/v1/members/me`)의 가입 방식과 이메일로 만든다.
 * 소셜 회원은 제공자 이름을 앞에 적고, 제공자가 이메일을 주지 않았으면 이름만 적는다. 값이 없으면 줄을 두지 않는다.
 */
const PROVIDER_NAMES: Record<string, string> = { KAKAO: "카카오", NAVER: "네이버", GOOGLE: "구글" }

export function accountLine(authProvider: unknown, email: unknown): string | null {
  const address = typeof email === "string" && email.trim() ? email.trim() : null
  const provider = typeof authProvider === "string" ? PROVIDER_NAMES[authProvider] : undefined
  if (provider) return address ? `${provider} 계정 · ${address}` : `${provider} 계정`
  return address
}
