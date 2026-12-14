/**
 * 공유 주소(`/s/{명소 ID}/{날짜}`, `/at/{위도},{경도}/{날짜}`)의 페이지. 경로 파일은 값을 읽어 여기로 넘긴다.
 *
 * 미리보기 카드는 `opengraph-image` 파일 대신 `/og/...` 경로의 라우트 핸들러가 그린다. 선택적 캐치올(`[[...date]]`) 안에는
 * `opengraph-image`를 둘 수 없고, 날짜가 있는 경로와 없는 경로로 나눠 두면 개발 서버가 그 페이지를 닫을 때마다 메모리를 다
 * 써 버리고 죽었다(Next 16.0.10, Turbopack). 카드 주소는 페이지 주소 앞에 `/og`를 붙인 것이다.
 */
import type { Metadata } from "next"
import { TonightApp } from "@/components/tonight/tonight-app"
import { loadShareCard, shareMeta, SITE_DESCRIPTION, SITE_NAME } from "@/lib/tonight/share-card"
import type { Entry } from "@/lib/tonight/share-url"
import type { EntryPreview } from "@/lib/tonight/spot-page"

/**
 * 페이지 제목과 설명, 미리보기 카드. `imagePath`는 카드를 그리는 `/og/...` 경로다.
 * 상대 경로는 Next가 배포 주소(Vercel의 운영 또는 미리보기 주소)를 앞에 붙인다.
 */
export async function shareMetadata(entry: Entry | null, imagePath: string): Promise<Metadata> {
  // 깨진 주소는 목록을 여니 첫 화면과 같은 제목을 쓴다
  if (!entry) return { title: SITE_NAME, description: SITE_DESCRIPTION }
  const { title, description } = shareMeta(await loadShareCard(entry))
  const images = [{ url: imagePath, width: 1200, height: 630, alt: title, type: "image/png" }]
  return {
    title,
    description,
    openGraph: { title, description, siteName: SITE_NAME, type: "website", locale: "ko_KR", images },
    twitter: { card: "summary_large_image", title, description, images },
  }
}

/** `initial`은 서버가 그려 둔 첫 장소 화면이다. 명소 주소에만 있다(`lib/tonight/spot-page.ts`) */
export function SharePage({ entry, initial = null }: { entry: Entry | null; initial?: EntryPreview | null }) {
  return <TonightApp entry={entry} initial={initial} />
}

