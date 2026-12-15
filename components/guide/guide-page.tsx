/**
 * 별 보기 안내(`/guide`, `/guide/{slug}`). 글은 `lib/guides/content.ts`에 있고, 서버가 다 그린다.
 * 절마다 끝에 그 물음에 답하는 곳(앱의 화면이나 다른 둘러보기 페이지)으로 가는 줄을 둔다.
 */
import { SeoPage, SeoRow } from "@/components/seo/seo-page"
import { GUIDE_INDEX, GUIDES, guidePath, otherGuides, type Guide, type GuideBlock } from "@/lib/guides/content"
import { jsonLdText } from "@/lib/tonight/spot-page"
import { guideJsonLd } from "@/lib/guides/meta"

function Block({ block }: { block: GuideBlock }) {
  switch (block.kind) {
    case "p":
      return <p className="gd-p">{block.text}</p>
    case "note":
      return <p className="guide-note">{block.text}</p>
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
        <dl className="guide-table">
          {block.rows.map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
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
              <b>{tip.title}</b>
              <span>{tip.body}</span>
            </li>
          ))}
        </ul>
      )
  }
}

function GuideRows({ guides }: { guides: readonly Guide[] }) {
  return (
    <ul className="rows">
      {guides.map((guide) => (
        <SeoRow key={guide.slug} href={guidePath(guide.slug)} name={guide.h1} sub={guide.summary} />
      ))}
    </ul>
  )
}

export function GuidePage({ guide }: { guide: Guide }) {
  return (
    <SeoPage section="guide" className="guide-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(guideJsonLd(guide)) }} />
      <article className="gd">
        <header className="gd-head">
          <h1>{guide.h1}</h1>
          <p className="gd-lead">{guide.lead}</p>
        </header>
        {guide.sections.map((section) => (
          <section key={section.id} id={section.id} className="gd-section">
            <h2>{section.heading}</h2>
            {section.blocks.map((block, index) => (
              <Block key={index} block={block} />
            ))}
            {section.links && section.links.length > 0 ? (
              <ul className="rows gd-links" aria-label="별볼일에서 보기">
                {section.links.map((link) => (
                  <SeoRow key={`${link.href}-${link.label}`} href={link.href} name={link.label} sub={link.sub} />
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </article>
      <section className="gd-section gd-more">
        <h2>다른 안내</h2>
        <GuideRows guides={otherGuides(guide.slug)} />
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
      <GuideRows guides={GUIDES} />
    </SeoPage>
  )
}
