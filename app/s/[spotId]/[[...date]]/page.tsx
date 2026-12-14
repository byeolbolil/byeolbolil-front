import { cache } from "react"
import { SharePage } from "@/components/share/share-page"
import { SITE_URL } from "@/lib/site"
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/tonight/share-card"
import { spotEntry, spotPath } from "@/lib/tonight/share-url"
import { jsonLdText, loadSpotPage, spotJsonLd, spotPageMetadata } from "@/lib/tonight/spot-page"

type Params = Promise<{ spotId: string; date?: string[] }>

/** 날짜 뒤에 경로가 더 붙은 주소는 깨진 주소로 보고 목록을 연다 */
async function entryOf(params: Params) {
  const { spotId, date } = await params
  return date && date.length > 1 ? null : spotEntry(spotId, date?.[0])
}

/** 제목과 본문이 같은 값을 쓴다. 한 요청에서 백엔드를 한 번만 부른다 */
const load = cache(async (spotId: number, date: string | null) => loadSpotPage({ kind: "spot", spotId, date }))

export async function generateMetadata({ params }: { params: Params }) {
  const { spotId, date } = await params
  const entry = await entryOf(params)
  // 깨진 주소는 목록을 여니 첫 화면과 같은 제목을 쓰고 색인하지 않는다
  if (entry?.kind !== "spot") return { title: SITE_NAME, description: SITE_DESCRIPTION, robots: { index: false } }
  const data = await load(entry.spotId, entry.date)
  return spotPageMetadata(entry.spotId, Boolean(date?.[0]), data, `/og/s/${spotId}${date?.[0] ? `/${date[0]}` : ""}`)
}

export default async function Page({ params }: { params: Params }) {
  const entry = await entryOf(params)
  const data = entry?.kind === "spot" ? await load(entry.spotId, entry.date) : null
  const place = data?.outlook?.places[0]
  const name = place?.name ?? data?.spot?.title
  const jsonLd =
    entry?.kind === "spot" && place && name
      ? spotJsonLd(
          { name, latitude: place.latitude, longitude: place.longitude, address: place.address, description: data?.spot?.description },
          `${SITE_URL}${spotPath(entry.spotId, null)}`,
        )
      : null
  return (
    <>
      {jsonLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(jsonLd) }} /> : null}
      <SharePage entry={entry} initial={data?.preview ?? null} />
    </>
  )
}
