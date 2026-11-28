import { shareMetadata, SharePage } from "@/components/share/share-page"
import { spotEntry } from "@/lib/tonight/share-url"

type Params = Promise<{ spotId: string; date?: string[] }>

/** 날짜 뒤에 경로가 더 붙은 주소는 깨진 주소로 보고 목록을 연다 */
async function entryOf(params: Params) {
  const { spotId, date } = await params
  return date && date.length > 1 ? null : spotEntry(spotId, date?.[0])
}

export async function generateMetadata({ params }: { params: Params }) {
  const { spotId, date } = await params
  return shareMetadata(await entryOf(params), `/og/s/${spotId}${date?.[0] ? `/${date[0]}` : ""}`)
}

export default async function Page({ params }: { params: Params }) {
  return <SharePage entry={await entryOf(params)} />
}
