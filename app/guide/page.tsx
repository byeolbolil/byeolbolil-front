import { GuideIndexPage } from "@/components/guide/guide-page"
import { guideIndexMetadata } from "@/lib/guides/meta"

/** 별 보기 안내의 모음. 글이 코드에 있어서 빌드할 때 한 번 그린다 */
export const metadata = guideIndexMetadata()

export default function Page() {
  return <GuideIndexPage />
}
