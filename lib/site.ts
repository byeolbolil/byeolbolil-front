/**
 * 사이트 전체가 함께 쓰는 값. 메타데이터, 사이트맵, robots.txt, 구조화 데이터가 이 주소를 앞에 붙인다.
 * Vercel 미리보기 주소에서 열어도 검색 로봇에게는 운영 주소를 알린다.
 */
import type { Metadata } from "next"

export const SITE_URL = "https://www.byeolbolil.com"

/**
 * 검색 사이트의 소유 확인 값. 구글 서치콘솔과 네이버 서치어드바이저가 HTML 태그 방식으로 확인할 때 주는 값이다.
 * 값이 없으면 그 태그를 내지 않는다.
 */
export function siteVerification(env: {
  GOOGLE_SITE_VERIFICATION?: string
  NAVER_SITE_VERIFICATION?: string
}): Metadata["verification"] | undefined {
  const google = env.GOOGLE_SITE_VERIFICATION?.trim()
  const naver = env.NAVER_SITE_VERIFICATION?.trim()
  if (!google && !naver) return undefined
  return {
    ...(google ? { google } : {}),
    ...(naver ? { other: { "naver-site-verification": naver } } : {}),
  }
}
