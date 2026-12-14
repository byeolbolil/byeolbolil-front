import type { Metadata } from "next"
import { cache } from "react"
import { SpotsPage } from "@/components/spots/spots-page"
import { loadSkyClasses, loadSpots, spotGroups, spotsIndexMeta } from "@/lib/tonight/spot-page"

/**
 * 명소 목록과 하늘 밝기는 하루 동안 데이터 캐시가 답하고, 페이지는 한 시간마다 다시 만든다.
 * 백엔드에 닿지 못해 비어 있는 페이지가 하루 내내 남지 않게 하려는 것이다.
 */
export const revalidate = 3600

/** 제목과 본문이 같은 값을 쓴다 */
const load = cache(async () => {
  const spots = await loadSpots()
  if (!spots) return null
  const open = spots.filter((spot) => spot.kind === "OPEN_SITE")
  return spotGroups(open, await loadSkyClasses(open))
})

export async function generateMetadata(): Promise<Metadata> {
  const { title, description } = spotsIndexMeta((await load()) ?? [])
  return {
    title,
    description,
    alternates: { canonical: "/spots" },
    openGraph: {
      title,
      description,
      url: "/spots",
      siteName: "별볼일",
      type: "website",
      locale: "ko_KR",
      images: [{ url: "/og-default.png", width: 1200, height: 630, alt: "별볼일, 오늘 밤 별 보기 좋은 곳과 시간", type: "image/png" }],
    },
  }
}

export default async function Page() {
  return <SpotsPage groups={await load()} />
}
