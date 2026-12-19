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
  GUIDE_CHECKS,
  PHOTO_SETTING_GLOSS,
  MCP_URL,
  SOURCES_CHECKED,
  type Guide,
  type GuideBlock,
  type GuideFigure,
} from "./content"
import { guideIndexMetadata, guideJsonLd, guideMetadata } from "./meta"
import { GUIDE_PHOTOS, isGuidePhoto } from "./photos"

const ROOT = join(__dirname, "..", "..")

/** 주소에 맞는 페이지 파일이 `app` 아래에 있는지. `/guide/{slug}`는 동적 경로라 안내 목록으로 본다 */
function routeExists(href: string): boolean {
  const path = href.split(/[?#]/)[0]
  if (path.startsWith("/guide/")) return findGuide(path.slice("/guide/".length)) !== null
  const dir = path === "/" ? "app" : join("app", ...path.split("/").filter(Boolean))
  return existsSync(join(ROOT, dir, "page.tsx"))
}

/** 안내에 나오는 그림. 머리 그림, 절 머리 그림, 글 사이의 그림 순서다 */
function figuresOf(guide: Guide): GuideFigure[] {
  return [
    guide.hero,
    ...guide.sections.flatMap((section) => [section.figure, ...section.blocks.flatMap((block) => (block.kind === "figure" ? [block.figure] : []))]),
  ]
}

function textOf(guide: Guide): string {
  const parts: string[] = [guide.title, guide.description, guide.h1, guide.lead, guide.hero.alt, guide.hero.caption]
  for (const section of guide.sections) {
    parts.push(section.heading, section.figure.alt, section.figure.caption)
    for (const block of section.blocks) {
      if (block.kind === "p" || block.kind === "note") parts.push(block.text)
      else if (block.kind === "figure") parts.push(block.figure.alt, block.figure.caption)
      else if (block.kind === "list" || block.kind === "steps") parts.push(...block.items)
      else if (block.kind === "tips") parts.push(...block.items.flatMap((tip) => [tip.title, tip.body]))
      else if (block.kind === "copy") parts.push(block.text, block.label)
      else parts.push(...block.rows.flat())
    }
    for (const source of section.sources ?? []) parts.push(source.label)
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
  "5": "타이머 5초(iPhone 사용 설명서)",
  "5~8": "눈이 어둠에 익는 시간(sources.ts, Webvision)",
  "40": "눈이 어둠에 익는 시간(sources.ts, Webvision)",
  "30": "구름 30%(sources.ts), 아이폰 노출 30초(사진을 찍은 사람의 설명, 공식 값이 아니라고 적는다)",
  "20": "구름 20%(sources.ts), 셔터 20초(촬영 시트, 직접 찍어 본 값)",
  "25": "달 25%(sources.ts, 정책)",
  "9": "반달 약 9%(sources.ts, Krisciunas & Schaefer)",
  "6": "달빛 달력 6주(moon-sheet)",
  "10": "하늘 밝기 10배(sources.ts), 은하수 고도 10°(sources.ts), 셔터 10초(촬영 시트), 타이머 10초(iPhone 사용 설명서), 아이폰 15 프로 맥스 사진의 노출 10초(촬영 정보)",
  "12": "태양 고도 12°(sources.ts), 천체 사진 12장과 12M과 하이퍼랩스 12초(삼성), 길게 12분(삼성 멤버스 후기)",
  "18": "태양 고도 18°(sources.ts)",
  "80": "습도 80%(sources.ts)",
  "73": "예보 오차(sources.ts, Ye & Chen 2013)",
  "58": "예보 오차(sources.ts, Ye & Chen 2013)",
  "800": "갤럭시 ISO(촬영 시트)",
  "1600": "아이폰 앱 ISO(촬영 시트)",
  "3200": "ISO(촬영 시트)",
  "15": "아이폰 앱 셔터(촬영 시트)",
  "1": "하이퍼랩스 1시간(삼성전자 뉴스룸)",
  "4": "20초짜리 12장이 4분(삼성 CamCyclopedia)",
  "300": "하이퍼랩스 야간 300x(갤럭시 S26 사용 설명서)",
  "24": "하이퍼랩스 2시간이 24초(1시간 12초의 두 배)",
  "8": "별 궤적 영상의 길이(올린 영상)",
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

  it("휴대폰 기종을 적은 절에는 만든 회사의 글이 출처로 달려 있다", () => {
    const OFFICIAL: Record<string, RegExp> = {
      galaxy: /^https:\/\/(community|news|www)\.samsung\.com\//,
      iphone: /^https:\/\/(support|www)\.apple\.com\//,
    }
    for (const [slug, host] of Object.entries(OFFICIAL)) {
      const guide = findGuide(slug) as Guide
      for (const section of guide.sections) {
        const official = (section.sources ?? []).filter((source) => source.official)
        expect(official.length, `${slug}#${section.id}`).toBeGreaterThan(0)
        for (const source of official) expect(source.href, source.label).toMatch(host)
      }
      // 기종 표 앞에는 내 휴대폰에서 보는 것이 가장 정확하다고 적는다
      const models = guide.sections.find((section) => section.id === "models")
      expect(models?.blocks.some((block) => block.kind === "p" && block.text.includes("가장 정확해요") && block.text.includes("업데이트"))).toBe(true)
    }
  })

  it("출처는 https 주소이고 한 절에 두 번 나오지 않는다", () => {
    for (const guide of GUIDES) {
      for (const section of guide.sections) {
        const hrefs = (section.sources ?? []).map((source) => source.href)
        expect(new Set(hrefs).size, `${guide.slug}#${section.id}`).toBe(hrefs.length)
        for (const href of hrefs) expect(href).toMatch(/^https:\/\//)
      }
    }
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
      // 기종 이름(S22~S26, 폴드3~7, 아이폰 12~17)과 OS 버전, 출처의 날짜는 값이 아니라서 뺀다
      const numbers = textOf(guide)
        .replace(/(?:S|폴드|플립|아이폰 |iPhone |SE |안드로이드 )\d+(?:~S?\d+)?/g, "")
        .replace(/20\d\d년(?: \d+월)?(?: \d+일)?/g, "")
        .match(/\d+(?:~\d+)?/g) ?? []
      for (const number of numbers) expect(SOURCED_NUMBERS, `${guide.slug}: ${number}`).toHaveProperty([number])
    }
  })

  it("촬영 설정의 풀이와 확인할 네 가지에도 출처가 있는 숫자만 쓴다", () => {
    const text = [...Object.values(PHOTO_SETTING_GLOSS), ...GUIDE_CHECKS.flatMap((check) => [check.label, check.sub])].join("\n")
    for (const number of text.match(/\d+/g) ?? []) expect(SOURCED_NUMBERS, number).toHaveProperty([number])
  })

  it("절마다 머리에 그림이 있고, 한 페이지에 같은 그림을 두 번 두지 않는다", () => {
    for (const guide of GUIDES) {
      const ids = figuresOf(guide).map((figure) => figure.id)
      expect(new Set(ids).size, guide.slug).toBe(ids.length)
      for (const figure of figuresOf(guide)) {
        expect(figure.alt.trim(), figure.id).not.toBe("")
        expect(figure.caption.trim(), figure.id).not.toBe("")
      }
    }
  })

  it("긴 절(문단 셋 이상)에는 글 사이에도 그림이 있다", () => {
    for (const guide of GUIDES) {
      for (const section of guide.sections) {
        const paragraphs = section.blocks.filter((block) => block.kind === "p").length
        const inline = section.blocks.filter((block) => block.kind === "figure").length
        if (paragraphs >= 3) expect(inline, `${guide.slug}#${section.id}`).toBeGreaterThan(0)
      }
    }
  })

  it("확인할 네 가지는 처음 가는 날 안내의 절로 간다", () => {
    const ids = (findGuide("first-night") as Guide).sections.map((section) => section.id)
    for (const check of GUIDE_CHECKS) expect(ids).toContain(check.section)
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

describe("AI에게 물어보기 안내", () => {
  const guide = findGuide("ai") as Guide
  const copies = guide.sections.flatMap((section) => section.blocks.filter((block): block is Extract<GuideBlock, { kind: "copy" }> => block.kind === "copy"))

  it("연결 주소와 Claude Code 명령을 복사할 한 줄로 두고, 단추 이름이 있다", () => {
    expect(MCP_URL).toBe("https://api.byeolbolil.com/mcp")
    const address = guide.sections.find((section) => section.id === "address")
    expect(address?.blocks[0]).toEqual({ kind: "copy", text: MCP_URL, label: "주소 복사" })
    expect(copies.map((block) => block.text)).toEqual([MCP_URL, `claude mcp add --transport http byeolbolil ${MCP_URL}`])
    for (const block of copies) expect(block.label.trim()).not.toBe("")
  })

  it("Claude와 ChatGPT 절에는 만든 회사의 글이 출처로 달려 있다", () => {
    const OFFICIAL: Record<string, RegExp> = { claude: /^https:\/\/support\.claude\.com\//, chatgpt: /^https:\/\/developers\.openai\.com\// }
    for (const [id, host] of Object.entries(OFFICIAL)) {
      const official = (guide.sections.find((section) => section.id === id)?.sources ?? []).filter((source) => source.official)
      expect(official.length, id).toBeGreaterThan(0)
      for (const source of official) expect(source.href).toMatch(host)
    }
  })

  it("출처를 확인한 날을 따로 적고, 다른 안내는 함께 쓰는 날을 쓴다", () => {
    expect(guide.sourcesChecked).toBe("2026년 12월 20일")
    expect(guide.sourcesChecked).not.toBe(SOURCES_CHECKED)
    for (const other of otherGuides("ai")) expect(other.sourcesChecked, other.slug).toBeUndefined()
  })

  it("머리 그림은 사진이 아니라 그린 그림이다", () => {
    expect(isGuidePhoto(guide.hero.id)).toBe(false)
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
      ...Object.values(PHOTO_PHONES).flatMap((phone) => [...phone.steps, phone.intro ?? "", phone.note, ...phone.settings.flat()]),
    ]
    for (const line of sheet) expect(text).toContain(line)
  })
})

describe("안내 페이지의 사진", () => {
  it("쓰는 사진은 모두 파일이 있고, 크기가 적혀 있고, 작가와 라이선스와 원본 페이지가 있다", () => {
    const used = new Set(GUIDES.flatMap((guide) => figuresOf(guide).map((figure) => figure.id)).filter(isGuidePhoto))
    expect([...used].sort()).toEqual(Object.keys(GUIDE_PHOTOS).sort())
    for (const [id, photo] of Object.entries(GUIDE_PHOTOS)) {
      for (const src of [photo.src, photo.small.src]) {
        const file = join(ROOT, "public", src)
        expect(existsSync(file), src).toBe(true)
        // 휴대폰에서 한 장이 200KB를 넘지 않게 줄여 둔다
        expect(readFileSync(file).length, src).toBeLessThan(200_000)
      }
      expect(photo.width * photo.height, id).toBeGreaterThan(0)
      expect(photo.credit, id).not.toBe("")
      // 영상은 눌러야 받지만 휴대폰 데이터를 생각해 1MB를 넘기지 않는다
      if (photo.video) expect(readFileSync(join(ROOT, "public", photo.video)).length, photo.video).toBeLessThan(1_000_000)
      // 우리가 그린 광해 지도와 별볼일 후기의 사진 말고는 원본 페이지로 잇고, 라이선스를 적는다
      if (id.startsWith("photo-galaxy-")) expect(photo.credit, id).toMatch(/^별볼일 후기, /)
      else if (id !== "photo-light-map") {
        expect(photo.url, id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/)
        expect(photo.credit, id).toMatch(/(CC BY(-SA)? [\d.]+|퍼블릭 도메인|CC0)$/)
      }
    }
  })

  it("긴 노출로 찍은 사진의 설명은 맨눈으로는 더 흐리다고 적는다", () => {
    for (const guide of GUIDES) {
      for (const figure of figuresOf(guide)) {
        if (["photo-stargazer", "photo-taegisan", "photo-phone", "photo-galaxy-astro", "photo-galaxy-portrait", "photo-galaxy-trails", "photo-iphone-milky-way", "photo-iphone-cottage", "photo-iphone-maine"].includes(figure.id)) expect(figure.caption, figure.id).toMatch(/맨눈/)
      }
    }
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

  it("미리보기 그림은 안내마다 따로 있고 파일이 있다", () => {
    const images = [...GUIDES.map((guide) => guideMetadata(guide)), guideIndexMetadata()].map((meta) => {
      const list = meta.openGraph?.images
      const first = (Array.isArray(list) ? list[0] : list) as { url: string }
      return first.url
    })
    expect(new Set(images).size).toBe(images.length)
    for (const url of images) expect(existsSync(join(ROOT, "public", url)), url).toBe(true)
    expect(guideJsonLd(GUIDES[0], "https://x.test").image).toBe(`https://x.test/guide/og-${GUIDES[0].slug}.png`)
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
