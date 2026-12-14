import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/site"
import { loadSpots, sitemapEntries } from "@/lib/tonight/spot-page"

/**
 * 첫 화면, 명소 모음, 열린 관측지마다의 명소 주소. 명소 목록(`GET /api/v1/spots`)은 하루 동안 데이터 캐시가 답하고,
 * 사이트맵은 한 시간마다 다시 만든다. 백엔드에 닿지 못하면 앞의 두 주소만 싣고, 다음에 다시 만들 때 채운다.
 */
export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return sitemapEntries(SITE_URL, await loadSpots())
}
