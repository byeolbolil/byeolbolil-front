import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/site"
import { loadEventList } from "@/lib/tonight/event-page"
import { loadSpots, sitemapEntries } from "@/lib/tonight/spot-page"

/**
 * 첫 화면, 명소 모음, 천문 현상 모음, 이번 주말, 별 보기 안내와 안내마다의 페이지, 다가오는 현상마다의 페이지, 열린 관측지마다의 명소 주소.
 * 명소 목록(`GET /api/v1/spots`)은 하루, 다가오는 현상은 한 시간 동안 데이터 캐시가 답한다. 백엔드에 닿지 못하면 그 주소들만 빠진다.
 *
 * 사이트맵 자체는 캐시하지 않고 요청마다 만든다. 한 시간마다 다시 만들게 두었더니, 백엔드가 다시 뜨는 동안 빌드한 빈
 * 사이트맵이 그대로 굳어 배포 뒤에도 나갔다. 데이터 캐시는 성공한 응답만 담으므로 실패는 그 요청 하나로 끝난다.
 */
export const dynamic = "force-dynamic"

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [spots, events] = await Promise.all([loadSpots(), loadEventList()])
  return sitemapEntries(SITE_URL, spots, events?.events.map((item) => item.event.id) ?? null)
}
