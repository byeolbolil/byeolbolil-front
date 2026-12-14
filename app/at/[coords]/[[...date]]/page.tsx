import { shareMetadata, SharePage } from "@/components/share/share-page"
import { coordsEntry } from "@/lib/tonight/share-url"

/** 요청마다 그린다. 까닭은 명소 주소(`app/s/...`)와 같다. 예보를 받지 못한 때의 제목이 페이지째 남지 않게 한다 */
export const dynamic = "force-dynamic"

type Params = Promise<{ coords: string; date?: string[] }>

/** 날짜 뒤에 경로가 더 붙은 주소는 깨진 주소로 보고 목록을 연다 */
async function entryOf(params: Params) {
  const { coords, date } = await params
  return date && date.length > 1 ? null : coordsEntry(coords, date?.[0])
}

export async function generateMetadata({ params }: { params: Params }) {
  const { coords, date } = await params
  const metadata = await shareMetadata(await entryOf(params), `/og/at/${coords}${date?.[0] ? `/${date[0]}` : ""}`)
  // 좌표 주소는 공유하려고 만든 주소라 검색에 싣지 않는다. 메신저의 미리보기 카드는 그대로다
  return { ...metadata, robots: { index: false } }
}

export default async function Page({ params }: { params: Params }) {
  return <SharePage entry={await entryOf(params)} />
}
