import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import {
  FIRST_NIGHT_BEFORE,
  FIRST_NIGHT_THERE,
  GUIDE_INDEX,
  GUIDES,
  PHONE_SCREEN_TIP,
  PHOTO_AFTER,
  PHOTO_BRING,
  PHOTO_MISTAKES,
  PHOTO_PHONES,
  findGuide,
  guidePath,
  otherGuides,
  type Guide,
} from "./content"
import { guideIndexMetadata, guideJsonLd, guideMetadata } from "./meta"

const ROOT = join(__dirname, "..", "..")

/** 주소에 맞는 페이지 파일이 `app` 아래에 있는지. `/guide/{slug}`는 동적 경로라 안내 목록으로 본다 */
function routeExists(href: string): boolean {
  const path = href.split(/[?#]/)[0]
  if (path.startsWith("/guide/")) return findGuide(path.slice("/guide/".length)) !== null
  const dir = path === "/" ? "app" : join("app", ...path.split("/").filter(Boolean))
  return existsSync(join(ROOT, dir, "page.tsx"))
}

function textOf(guide: Guide): string {
  const parts: string[] = [guide.title, guide.description, guide.h1, guide.lead]
  for (const section of guide.sections) {
    parts.push(section.heading)
    for (const block of section.blocks) {
      if (block.kind === "p" || block.kind === "note") parts.push(block.text)
      else if (block.kind === "list" || block.kind === "steps") parts.push(...block.items)
      else if (block.kind === "tips") parts.push(...block.items.flatMap((tip) => [tip.title, tip.body]))
      else parts.push(...block.rows.flat())
    }
    for (const link of section.links ?? []) parts.push(link.label, link.sub)
  }
  return parts.join("\n")
}

/**
 * 안내에 나오는 숫자와 그 출처. 새 숫자를 쓰려면 출처를 찾아 여기와 `content.ts` 머리의 목록에 함께 적는다.
 * 앱 글은 `lib/tonight/sources.ts`("추천 기준과 출처")와 별 사진 찍기 시트, SCORING.md는 백엔드 저장소의 문서다.
 */
const SOURCED_NUMBERS: Record<string, string> = {
  "2": "새벽 2시(sources.ts), 맑은 시간 2시간(sources.ts)",
  "2~10": "타이머(촬영 시트)",
  "3": "맑은 시간 3시간(sources.ts)",
  "5~8": "눈이 어둠에 익는 시간(sources.ts, Webvision)",
  "40": "눈이 어둠에 익는 시간(sources.ts, Webvision)",
  "30": "구름 30%(sources.ts), 아이폰 노출 최대 30초(촬영 시트)",
  "20": "구름 20%(sources.ts), 셔터 20초(촬영 시트)",
  "25": "달 25%(sources.ts, 정책)",
  "9": "반달 약 9%(sources.ts, Krisciunas & Schaefer)",
  "6": "달빛 달력 6주(moon-sheet)",
  "10": "하늘 밝기 10배(sources.ts), 은하수 고도 10°(sources.ts), 손으로 10초(촬영 시트), 셔터 10초(촬영 시트)",
  "12": "태양 고도 12°(sources.ts)",
  "18": "태양 고도 18°(sources.ts)",
  "80": "습도 80%(sources.ts)",
  "73": "예보 오차(sources.ts, Ye & Chen 2013)",
  "58": "예보 오차(sources.ts, Ye & Chen 2013)",
  "800": "갤럭시 ISO(촬영 시트)",
  "1600": "아이폰 앱 ISO(촬영 시트)",
  "3200": "ISO(촬영 시트)",
  "15": "아이폰 앱 셔터(촬영 시트)",
  "3800": "화이트밸런스(촬영 시트)",
  "4500": "화이트밸런스(촬영 시트)",
}

describe("별 보기 안내의 글", () => {
  it("안내마다 제목, 설명, h1, 첫 문단, 한 줄 요약이 있고 제목은 별볼일로 끝난다", () => {
    for (const guide of GUIDES) {
      for (const value of [guide.title, guide.description, guide.h1, guide.lead, guide.summary]) expect(value.trim()).not.toBe("")
      expect(guide.title.endsWith(" | 별볼일")).toBe(true)
      expect(guide.sections.length).toBeGreaterThan(0)
    }
    expect(GUIDE_INDEX.title.endsWith(" | 별볼일")).toBe(true)
  })

  it("주소 이름은 겹치지 않고 영문 소문자와 하이픈이다", () => {
    const slugs = GUIDES.map((guide) => guide.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    for (const slug of slugs) expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/)
  })

  it("제목과 h1과 설명은 안내끼리 겹치지 않는다", () => {
    for (const key of ["title", "h1", "description"] as const) {
      const values = GUIDES.map((guide) => guide[key])
      expect(new Set(values).size).toBe(values.length)
    }
  })

  it("한 안내 안에서 절의 id는 겹치지 않는다", () => {
    for (const guide of GUIDES) {
      const ids = guide.sections.map((section) => section.id)
      expect(new Set(ids).size, guide.slug).toBe(ids.length)
    }
  })

  it("절 끝의 링크는 있는 페이지로 간다", () => {
    for (const guide of GUIDES) {
      for (const section of guide.sections) {
        for (const link of section.links ?? []) expect(routeExists(link.href), `${guide.slug}#${section.id} → ${link.href}`).toBe(true)
      }
    }
    for (const guide of GUIDES) expect(routeExists(guidePath(guide.slug))).toBe(true)
    expect(routeExists("/guide")).toBe(true)
  })

  it("처음 가는 날 안내는 첫 화면, 달빛 달력, 광해 지도, 지역별 명소, 이번 주말로 잇는다", () => {
    const guide = findGuide("first-night") as Guide
    const labels = guide.sections.flatMap((section) => (section.links ?? []).map((link) => link.label))
    for (const label of ["오늘 밤 추천", "달빛 달력", "광해 지도", "지역별 명소", "이번 주말"]) expect(labels).toContain(label)
    // 절마다 앱에서 답하는 곳으로 가는 줄이 있다
    for (const section of guide.sections) expect(section.links?.length ?? 0, section.id).toBeGreaterThan(0)
  })

  it("숫자는 출처가 있는 값만 쓴다", () => {
    for (const guide of [...GUIDES]) {
      const numbers = textOf(guide).match(/\d+(?:~\d+)?/g) ?? []
      for (const number of numbers) expect(SOURCED_NUMBERS, `${guide.slug}: ${number}`).toHaveProperty([number])
    }
  })

  it("검색 로봇 점검(check-crawl)이 안내마다 주소와 h1을 본다", () => {
    const script = readFileSync(join(ROOT, "scripts", "check-crawl.mjs"), "utf8")
    expect(script).toContain(`["/guide", "${GUIDE_INDEX.h1}"]`)
    for (const guide of GUIDES) expect(script).toContain(`["${guidePath(guide.slug)}", "${guide.h1}"]`)
  })

  it("다른 안내는 자기를 뺀 나머지다", () => {
    expect(otherGuides("first-night").map((guide) => guide.slug)).toEqual(GUIDES.filter((guide) => guide.slug !== "first-night").map((guide) => guide.slug))
  })
})

describe("시트와 페이지가 같은 글을 쓴다", () => {
  it("처음 별 보러 간다면 시트의 안내는 모두 페이지에 그대로 있다", () => {
    const tips = (findGuide("first-night") as Guide).sections.flatMap((section) =>
      section.blocks.flatMap((block) => (block.kind === "tips" ? block.items : [])),
    )
    for (const item of [...FIRST_NIGHT_BEFORE, ...FIRST_NIGHT_THERE, PHONE_SCREEN_TIP]) expect(tips).toContainEqual(item)
    const ids = [...FIRST_NIGHT_BEFORE, ...FIRST_NIGHT_THERE].map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it("별 사진 찍기 시트의 글은 모두 페이지에 그대로 있다", () => {
    const text = textOf(findGuide("phone-photo") as Guide)
    const sheet = [
      ...PHOTO_BRING,
      PHOTO_AFTER,
      ...PHOTO_MISTAKES,
      ...Object.values(PHOTO_PHONES).flatMap((phone) => [...phone.steps, phone.note, ...phone.settings.flat()]),
    ]
    for (const line of sheet) expect(text).toContain(line)
  })
})

describe("안내 페이지의 메타데이터", () => {
  it("대표 주소와 미리보기가 그 안내의 주소다", () => {
    for (const guide of GUIDES) {
      const meta = guideMetadata(guide)
      expect(meta.title).toBe(guide.title)
      expect(meta.description).toBe(guide.description)
      expect(meta.alternates?.canonical).toBe(`/guide/${guide.slug}`)
      expect(meta.openGraph).toMatchObject({ url: `/guide/${guide.slug}`, title: guide.title.replace(" | 별볼일", "") })
    }
    expect(guideIndexMetadata().alternates?.canonical).toBe("/guide")
  })

  it("구조화 데이터는 지은이를 별볼일로 적고 날짜를 지어내지 않는다", () => {
    const ld = guideJsonLd(GUIDES[0], "https://x.test")
    expect(ld).toMatchObject({
      "@type": "Article",
      headline: GUIDES[0].h1,
      url: `https://x.test/guide/${GUIDES[0].slug}`,
      author: { "@type": "Organization", name: "별볼일" },
    })
    expect(ld).not.toHaveProperty("datePublished")
  })
})
