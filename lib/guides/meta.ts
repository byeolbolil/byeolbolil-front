/**
 * 별 보기 안내 페이지의 메타데이터와 구조화 데이터. 글은 `content.ts`에 있다.
 *
 * 구조화 데이터는 `Article`이다. 지은이는 사람이 아니라 별볼일이라 Organization으로 적고, 쓴 날짜는 글마다 따로 남기지 않아서
 * 넣지 않는다. `HowTo`는 구글이 2023년에 리치 결과를 거둬들여서 쓰지 않는다.
 */
import type { Metadata } from "next"
import { SITE_URL } from "@/lib/site"
import { GUIDE_INDEX, GUIDE_INDEX_PATH, SITE_NAME, guidePath, type Guide } from "./content"

/**
 * 안내마다의 미리보기 그림. `scripts/render-guide-og.mjs`가 기본 미리보기와 같은 바탕에 그 안내의 제목을 적어 만든다.
 * 머리 사진을 그대로 쓰지 않는 것은 1200×630에 맞추려면 잘라야 해서다(CC BY-SA 사진은 자르지 않는다)
 */
export function guidePreview(key: string, h1: string) {
  return { url: `/guide/og-${key}.png`, width: 1200, height: 630, alt: `별볼일 별 보기 안내, ${h1}`, type: "image/png" }
}

function pageMetadata(path: string, title: string, description: string, type: "article" | "website", preview: ReturnType<typeof guidePreview>): Metadata {
  const ogTitle = title.replace(` | ${SITE_NAME}`, "")
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title: ogTitle, description, url: path, siteName: SITE_NAME, type, locale: "ko_KR", images: [preview] },
    twitter: { card: "summary_large_image", title: ogTitle, description, images: [preview] },
  }
}

export function guideMetadata(guide: Guide): Metadata {
  return pageMetadata(guidePath(guide.slug), guide.title, guide.description, "article", guidePreview(guide.slug, guide.h1))
}

export function guideIndexMetadata(): Metadata {
  return pageMetadata(GUIDE_INDEX_PATH, GUIDE_INDEX.title, GUIDE_INDEX.description, "website", guidePreview("index", GUIDE_INDEX.h1))
}

export function guideJsonLd(guide: Guide, siteUrl = SITE_URL): Record<string, unknown> {
  const site = { "@type": "Organization", name: SITE_NAME, url: `${siteUrl}/` }
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.h1,
    description: guide.description,
    inLanguage: "ko",
    url: `${siteUrl}${guidePath(guide.slug)}`,
    mainEntityOfPage: `${siteUrl}${guidePath(guide.slug)}`,
    image: `${siteUrl}${guidePreview(guide.slug, guide.h1).url}`,
    author: site,
    publisher: site,
  }
}
