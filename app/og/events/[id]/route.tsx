import { eventOgImage } from "@/components/share/event-image"

/** 요청마다 그린다. 빌드할 때 그리면 그때 백엔드에 닿지 못한 카드가 굳는다. 값은 데이터 캐시가, 카드는 응답 머리가 캐시한다 */
export const dynamic = "force-dynamic"

/** `/events/{id}`의 미리보기 카드. 현상 목록은 데이터 캐시(한 시간)가 답하고, 받지 못하면 캐시하지 않는 카드를 그린다 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return eventOgImage(decodeURIComponent(id))
}
