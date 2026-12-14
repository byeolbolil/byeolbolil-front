/**
 * 로그인 창에 보일 소셜 로그인. 제공자마다 앱이 개발 상태이면 등록한 계정만 로그인되므로, 누구나 쓸 수 있게 열린 것만
 * 환경변수 `NEXT_PUBLIC_SOCIAL_PROVIDERS`에 적어 보인다(쉼표로 나눈 이름, 적은 순서대로). 심사를 마친 제공자는 Vercel
 * 설정만 바꿔서 연다(백엔드 이슈 #53).
 *
 * - 변수가 없으면 셋 다 보인다(이 변수가 생기기 전과 같다).
 * - 변수가 있는데 비어 있으면 하나도 보이지 않는다. 로그인 창은 소셜 영역과 그 아래 고지를 함께 숨긴다.
 * - 모르는 이름과 같은 이름의 두 번째는 버린다. 대소문자와 앞뒤 빈칸은 가리지 않는다.
 */
export type SocialProvider = "kakao" | "naver" | "google"

export const ALL_SOCIAL_PROVIDERS: readonly SocialProvider[] = ["kakao", "naver", "google"]

export function socialProviders(raw: string | undefined): SocialProvider[] {
  if (raw === undefined) return [...ALL_SOCIAL_PROVIDERS]
  const chosen: SocialProvider[] = []
  for (const part of raw.split(",")) {
    const name = part.trim().toLowerCase()
    const known = ALL_SOCIAL_PROVIDERS.find((provider) => provider === name)
    if (known && !chosen.includes(known)) chosen.push(known)
  }
  return chosen
}
