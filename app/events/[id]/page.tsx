import { notFound } from "next/navigation"
import { cache } from "react"
import { EventPage } from "@/components/events/event-page"
import { darkAction, eventPageMetadata, forecastAction, loadEventList, loadNight, lookupEvent } from "@/lib/tonight/event-page"
import { loadSkies, loadSpots } from "@/lib/tonight/spot-page"

/**
 * 요청마다 그린다. 다가오는 현상과 그 밤의 추천(한 시간), 명소 목록과 하늘 밝기(하루)는 데이터 캐시가 답한다.
 * 데이터 캐시는 성공한 응답만 담으므로 백엔드가 멈춘 동안의 요청만 비고 다음 요청은 다시 묻는다.
 */
export const dynamic = "force-dynamic"

type Params = Promise<{ id: string }>

/** 제목과 본문이 같은 값을 쓴다 */
const lookup = cache(async (id: string) => {
  const list = await loadEventList()
  return list ? { list, found: lookupEvent(list, id) } : null
})

const action = cache(async (id: string) => {
  const result = await lookup(id)
  if (result?.found.kind !== "upcoming") return null
  const item = result.found.item
  if (item.withinForecast) return forecastAction(item.night, await loadNight(item.night))
  // 예보가 닿지 않는 밤. 하늘이 어두운 곳을 고르고, 오늘 밤 길이 막힌 명소(겨울 통제)는 그 밤에도 막혀 있으면 뺀다
  const [spots, tonight] = await Promise.all([loadSpots(), loadNight(result.list.startDate)])
  const open = spots?.filter((spot) => spot.kind === "OPEN_SITE") ?? null
  return darkAction(item, result.list.startDate, open, open ? await loadSkies(open) : null, tonight?.closedPlaces ?? [])
})

export async function generateMetadata({ params }: { params: Params }) {
  const { id } = await params
  const result = await lookup(decodeURIComponent(id))
  return eventPageMetadata(decodeURIComponent(id), result?.found ?? null)
}

export default async function Page({ params }: { params: Params }) {
  const id = decodeURIComponent((await params).id)
  const result = await lookup(id)
  // 현상 목록을 받았는데 없는 주소면 404다. 받지 못했으면 404로 굳지 않게 "불러오지 못했어요"를 그린다
  if (result?.found.kind === "unknown") notFound()
  return <EventPage lookup={result?.found ?? null} action={await action(id)} tonight={result?.list.startDate} />
}
