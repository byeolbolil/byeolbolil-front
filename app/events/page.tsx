import type { Metadata } from "next"
import { cache } from "react"
import { EventsPage } from "@/components/events/events-page"
import { eventListItems, eventsIndexMeta, loadEventList } from "@/lib/tonight/event-page"

/**
 * 다가오는 현상(한 시간)은 데이터 캐시가 답하고 페이지는 요청마다 그린다. 데이터 캐시는 성공한 응답만 담으므로 백엔드에
 * 닿지 못한 요청만 "불러오지 못했어요"를 보이고, 빈 목록이 굳어 나가지 않는다(`lib/tonight/route-cache.test.ts`).
 */
export const dynamic = "force-dynamic"

const load = cache(loadEventList)

export async function generateMetadata(): Promise<Metadata> {
  const list = await load()
  const { title, description } = eventsIndexMeta(list)
  return {
    title,
    description,
    alternates: { canonical: "/events" },
    openGraph: {
      title,
      description,
      url: "/events",
      siteName: "별볼일",
      type: "website",
      locale: "ko_KR",
      images: [{ url: "/og-default.png", width: 1200, height: 630, alt: "별볼일, 오늘 밤 별 보기 좋은 곳과 시간", type: "image/png" }],
    },
  }
}

export default async function Page() {
  const list = await load()
  return <EventsPage items={list ? eventListItems(list) : null} />
}
