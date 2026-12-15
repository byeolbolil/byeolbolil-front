import { weekendOgImage } from "@/components/share/weekend-image"

/** 요청마다 그린다. 빌드할 때 그리면 그때 백엔드에 닿지 못한 카드가 굳는다. 값은 데이터 캐시가, 카드는 응답 머리가 캐시한다 */
export const dynamic = "force-dynamic"

/** `/weekend`의 정사각 카드(1080×1080). 인스타그램 피드에 올리는 그림이다 */
export async function GET() {
  return weekendOgImage(true)
}
