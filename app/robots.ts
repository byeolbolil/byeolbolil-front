import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/site"

/**
 * 검색 로봇에게 읽지 말라고 할 곳. 미리보기 카드 그림(`/og/`), 로그인과 소셜 로그인의 돌아오는 주소, 좌표 주소(`/at/`),
 * 로그인한 사람만 보는 계획 화면(`/plans/`)이다.
 * 좌표 주소는 공유하려고 만든 주소라 검색에 싣지 않는다(페이지에도 noindex를 단다).
 *
 * `/api/`는 막지 않는다. 구글은 페이지를 브라우저처럼 그려 보고 색인하는데, 그때 앱이 부르는 `/api/...`를 막으면 장소
 * 화면이 추천을 받지 못해 서버가 그려 둔 본문 대신 오류 화면을 읽는다.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/og/", "/oauth/", "/login", "/at/", "/plans/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
