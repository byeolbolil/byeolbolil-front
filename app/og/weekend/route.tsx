import { weekendOgImage } from "@/components/share/weekend-image"

/** 요청마다 그린다. 빌드할 때 그리면 그때 백엔드에 닿지 못한 카드가 굳는다. 값은 데이터 캐시가, 카드는 응답 머리가 캐시한다 */
export const dynamic = "force-dynamic"

/** `/weekend`의 미리보기 카드(1200×630). 목요일에 SNS에 올리는 그림이기도 하다 */
export async function GET() {
  return weekendOgImage(false)
}
