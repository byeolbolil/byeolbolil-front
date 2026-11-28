import { shareOgImage } from "@/components/share/share-image"
import { spotEntry } from "@/lib/tonight/share-url"

/** `/s/{명소 ID}/{날짜}`의 미리보기 카드. 주소는 페이지 주소 앞에 `/og`를 붙인 것이다 */
export async function GET(_request: Request, { params }: { params: Promise<{ spotId: string; date?: string[] }> }) {
  const { spotId, date } = await params
  return shareOgImage(date && date.length > 1 ? null : spotEntry(spotId, date?.[0]))
}
