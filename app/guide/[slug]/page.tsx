import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { GuidePage } from "@/components/guide/guide-page"
import { GUIDES, findGuide } from "@/lib/guides/content"
import { guideMetadata } from "@/lib/guides/meta"

/**
 * 안내 하나. 글이 코드에 있고 백엔드에 묻지 않아서 빌드할 때 다 그려 둔다. 목록에 없는 주소는 404다.
 */
export const dynamicParams = false

type Params = Promise<{ slug: string }>

export function generateStaticParams() {
  return GUIDES.map((guide) => ({ slug: guide.slug }))
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const guide = findGuide((await params).slug)
  return guide ? guideMetadata(guide) : {}
}

export default async function Page({ params }: { params: Params }) {
  const guide = findGuide((await params).slug)
  if (!guide) notFound()
  return <GuidePage guide={guide} />
}
