/**
 * 서버가 다 그리는 둘러보기 페이지(명소 모음, 천문 현상, 이번 주말, 별 보기 안내)의 틀. 머리와 목록 줄은 앱 화면(`.bb`)의 것을 그대로 쓰고,
 * 아래에 이 페이지들과 첫 화면을 서로 잇는 링크 줄을 둔다. 검색 로봇이 한 페이지로 들어와도 나머지로 건너갈 수 있게 한다.
 */
import "@/components/tonight/tonight.css"
import "./seo.css"
import type { ReactNode } from "react"

export type SeoSection = "spots" | "events" | "weekend" | "guide"

const LINKS: ReadonlyArray<{ href: string; label: string; section?: SeoSection }> = [
  { href: "/", label: "오늘 밤 추천" },
  { href: "/guide", label: "별 보기 안내", section: "guide" },
  { href: "/weekend", label: "이번 주말", section: "weekend" },
  { href: "/events", label: "천문 현상", section: "events" },
  { href: "/spots", label: "지역별 명소", section: "spots" },
]

export function SeoPage({ section, className, children }: { section: SeoSection; className?: string; children: ReactNode }) {
  return (
    <div className={`bb seo-page${className ? ` ${className}` : ""}`}>
      <header className="top">
        <div className="brand">
          <a href="/" className="home-link" aria-label="처음으로">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/wordmark.svg" alt="" width={86} height={30} />
          </a>
          <span className="slogan">오늘 밤, 별 볼 일 있나요?</span>
        </div>
      </header>
      <main className="seo-body">
        {children}
        <nav className="credit-line links seo-nav" aria-label="둘러보기">
          {LINKS.map((link) => (
            <a key={link.href} href={link.href} aria-current={link.section === section ? "page" : undefined}>
              {link.label}
            </a>
          ))}
        </nav>
      </main>
    </div>
  )
}

/** 페이지 안의 장소나 현상 한 줄. 앱 목록의 줄과 같은 모양이고, 순위와 등급은 있을 때만 둔다 */
export function SeoRow({ href, name, sub, rank, end }: { href: string; name: string; sub?: string; rank?: number; end?: ReactNode }) {
  return (
    <li>
      <a className={`row${rank !== undefined ? " ranked" : ""}${end ? " has-end" : ""}`} href={href}>
        {rank !== undefined ? (
          <span className="row-rank row-slot" aria-label={`${rank}번째`}>
            {rank}
          </span>
        ) : null}
        <span className="row-text">
          <span className="row-name">{name}</span>
          {sub ? <span className="row-sub">{sub}</span> : null}
        </span>
        {end}
      </a>
    </li>
  )
}
