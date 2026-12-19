/**
 * 별 보기 안내(`/guide`, `/guide/{slug}`). 글은 `lib/guides/content.ts`에 있고, 서버가 다 그린다.
 * 절마다 그림으로 시작한다. 글을 읽지 않고 내려도 그림과 제목, 그림 설명 한 줄로 요점이 읽히게 하고, 문단은 그 아래의 자세한 설명이다.
 * 넓은 화면에서는 절 머리의 그림을 왼쪽에 두고 글을 오른쪽에 둔다. 절마다 끝에 그 물음에 답하는 곳으로 가는 줄을 둔다.
 */
import type { ReactNode } from "react"
import { SeoPage, SeoRow } from "@/components/seo/seo-page"
import { GUIDE_INDEX, GUIDES, PHOTO_SETTING_GLOSS, SOURCES_CHECKED, guidePath, otherGuides, type Guide, type GuideBlock, type GuideSource } from "@/lib/guides/content"
import { GUIDE_PHOTOS, isGuidePhoto } from "@/lib/guides/photos"
import { jsonLdText } from "@/lib/tonight/spot-page"
import { guideJsonLd } from "@/lib/guides/meta"
import { CopyLine } from "./copy-line"
import { Checks, Figure, Photo } from "./figures"
import { ThumbArt } from "./thumb-art"
import { PhoneArt, TIP_ART } from "./tip-art"
import "./guide.css"

const TIP_ICON: Record<string, ReactNode> = { ...TIP_ART, phone: <PhoneArt /> }

function Block({ block, local }: { block: GuideBlock; local: boolean }) {
  switch (block.kind) {
    case "p":
      return <p className="gd-p">{block.text}</p>
    case "note":
      return <p className="guide-note">{block.text}</p>
    case "figure":
      return <Figure figure={block.figure} local={local} />
    case "copy":
      return <CopyLine text={block.text} label={block.label} />
    case "list":
      return (
        <ul className="guide-list gd-list">
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )
    case "steps":
      return (
        <ol className="guide-steps gd-list">
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      )
    case "table":
      return (
        <dl className={block.rows.some(([key]) => PHOTO_SETTING_GLOSS[key]) ? "guide-table gd-table" : "guide-table"}>
          {block.rows.map(([key, value]) => (
            <div key={key}>
              <dt>
                {key}
                {PHOTO_SETTING_GLOSS[key] ? <small>{PHOTO_SETTING_GLOSS[key]}</small> : null}
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )
    case "tips":
      return (
        <ul className="gd-tips">
          {block.items.map((tip) => (
            <li key={tip.id}>
              {TIP_ICON[tip.id] ? <span className="gd-art">{TIP_ICON[tip.id]}</span> : null}
              <span className="gd-tip-text">
                <b>{tip.title}</b>
                <span>{tip.body}</span>
              </span>
            </li>
          ))}
        </ul>
      )
  }
}

/** 절의 출처. 만든 회사의 글과 그 밖의 글을 나눠 적어서 어디까지가 공식 안내인지 보이게 한다 */
function Sources({ sources, checked }: { sources: readonly GuideSource[]; checked: string }) {
  return (
    <div className="gd-sources">
      <b>출처</b>
      <ul>
        {sources.map((source) => (
          <li key={source.href}>
            <a href={source.href} target="_blank" rel="noopener noreferrer">
              {source.label}
            </a>
            {source.official ? null : <span> 공식 글 아님</span>}
          </li>
        ))}
      </ul>
      <span>{checked}에 확인했어요. 그 뒤에 바뀌었을 수 있어요.</span>
    </div>
  )
}

/** 안내 칸. 그 안내의 머리 사진과 제목, 한 줄 요약 */
function GuideCards({ guides }: { guides: readonly Guide[] }) {
  return (
    <ul className="gd-cards">
      {guides.map((guide) => (
        <li key={guide.slug}>
          <a href={guidePath(guide.slug)}>
            {isGuidePhoto(guide.hero.id) ? (
              <span className="gd-card-photo" data-portrait={GUIDE_PHOTOS[guide.hero.id].height > GUIDE_PHOTOS[guide.hero.id].width ? "" : undefined}>
                <Photo id={guide.hero.id} alt="" sizes="160px" />
              </span>
            ) : (
              <span className="gd-card-photo gd-card-art">
                <ThumbArt id={guide.hero.id} />
              </span>
            )}
            <span className="gd-card-text">
              <b>{guide.h1}</b>
              <span>{guide.summary}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  )
}

export function GuidePage({ guide }: { guide: Guide }) {
  const local = guide.slug === "first-night"
  return (
    <SeoPage section="guide" className="guide-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(guideJsonLd(guide)) }} />
      <article className="gd">
        <header className="gd-head">
          <h1>{guide.h1}</h1>
          <Figure figure={guide.hero} hero />
          <p className="gd-lead">{guide.lead}</p>
          {guide.checks ? <Checks local={local} /> : null}
        </header>
        {guide.sections.map((section) => (
          <section key={section.id} id={section.id} className="gd-section">
            <h2>{section.heading}</h2>
            <div className="gd-lead-fig">
              <Figure figure={section.figure} local={local} />
            </div>
            <div className="gd-body">
              {section.blocks.map((block, index) => (
                <Block key={index} block={block} local={local} />
              ))}
              {section.links && section.links.length > 0 ? (
                <ul className="rows gd-links" aria-label="별볼일에서 보기">
                  {section.links.map((link) => (
                    <SeoRow key={`${link.href}-${link.label}`} href={link.href} name={link.label} sub={link.sub} />
                  ))}
                </ul>
              ) : null}
              {section.sources && section.sources.length > 0 ? <Sources sources={section.sources} checked={guide.sourcesChecked ?? SOURCES_CHECKED} /> : null}
            </div>
          </section>
        ))}
      </article>
      <section className="gd-more">
        <h2>다른 안내</h2>
        <GuideCards guides={otherGuides(guide.slug)} />
      </section>
    </SeoPage>
  )
}

export function GuideIndexPage() {
  return (
    <SeoPage section="guide" className="guide-page guide-index">
      <header className="gd-head">
        <h1>{GUIDE_INDEX.h1}</h1>
        <p className="gd-lead">{GUIDE_INDEX.lead}</p>
      </header>
      <GuideCards guides={GUIDES} />
      <section className="gd-more">
        <h2>가기 전에 확인할 네 가지</h2>
        <Checks local={false} />
      </section>
    </SeoPage>
  )
}
