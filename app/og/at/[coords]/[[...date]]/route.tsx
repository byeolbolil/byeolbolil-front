import { shareOgImage } from "@/components/share/share-image"
import { coordsEntry } from "@/lib/tonight/share-url"

/** `/at/{위도},{경도}/{날짜}`의 미리보기 카드. 주소는 페이지 주소 앞에 `/og`를 붙인 것이다 */
export async function GET(_request: Request, { params }: { params: Promise<{ coords: string; date?: string[] }> }) {
  const { coords, date } = await params
  return shareOgImage(date && date.length > 1 ? null : coordsEntry(coords, date?.[0]))
}
