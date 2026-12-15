import { cache } from "react"
import { WeekendPage } from "@/components/weekend/weekend-page"
import { loadWeekend, weekendMetadata } from "@/lib/tonight/weekend"

/**
 * 요청마다 그린다. 일곱 밤의 요약과 두 밤의 추천은 데이터 캐시가 한 시간 동안 답한다. 성공한 응답만 담기므로 백엔드가 멈춘
 * 동안의 요청만 "예보를 불러오지 못했어요"를 보인다.
 */
export const dynamic = "force-dynamic"

const load = cache(() => loadWeekend())

export async function generateMetadata() {
  return weekendMetadata(await load())
}

export default async function Page() {
  return <WeekendPage view={await load()} />
}
