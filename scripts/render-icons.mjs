/**
 * 로고 파일을 만든다. 로고는 '별볼일' 세 글자를 직선과 원으로 짠 워드마크이고, '볼'의 ㅗ 세로획이 별을 겨누는
 * 망원경이다. 앱 아이콘은 그 '볼' 한 글자를 밤하늘 색 타일에 올린 것이다. 도형은 이 파일에만 있고, 아래 파일은 모두
 * 여기서 나온다. 시안과 고른 과정은 백엔드 저장소 docs/decisions.md의 로고 항목에 있다.
 *
 *     node scripts/render-icons.mjs
 *
 * 만드는 파일:
 *     public/icon.svg                   파비콘. 작게 보이므로 획을 굵게 했다
 *     public/favicon.ico                16, 32, 48px. 브라우저가 따로 찾는 파비콘
 *     public/icons/mark.svg             앱 아이콘 원본 (둥근 타일)
 *     public/icons/wordmark.svg         어두운 바탕용 워드마크 (머리에 쓴다)
 *     public/icons/wordmark-ink.svg     밝은 바탕용 워드마크
 *     public/icons/icon-192.png, icon-512.png   홈 화면과 설치 화면용
 *     public/icons/icon-maskable-512.png        기기가 모양을 잘라 쓰는 아이콘. 글자를 가운데 안전 영역 안에 둔다
 *     public/icons/apple-touch-icon.png (180px)  iOS 홈 화면용. iOS가 모서리를 깎으므로 네모로 채운다
 *
 * PNG는 Playwright의 Chromium으로 SVG를 그려서 만든다 (`npx playwright install chromium`).
 */
import { writeFile } from "node:fs/promises"
import path from "node:path"
import { chromium } from "playwright"

const ROOT = path.resolve(import.meta.dirname, "..")
const PUBLIC = path.join(ROOT, "public")

const INK = "#F1ECE2"
const INK_DARK = "#141838"
const STAR = "#FFD27A"
const STAR_ON_LIGHT = "#E0A630"
const SKY_TOP = "#2B2F6E"
const SKY_BOTTOM = "#0B0F28"

/** 0..100 칸 하나에 그린 글자. 획은 둥근 끝의 선이다 */
const BYEOL = "M22 14 V46 H44 V14 M22 32 H44 M74 12 V50 M58 25 H74 M58 37 H74 M24 60 H74 V72 H26 V84 H76"
const BOL = "M26 10 V30 H56 V10 M26 20 H56 M18 50 H82 M24 62 H74 V73 H26 V84 H76 M50 50 L64 40"
const BOL_LENS = "M62 41.5 L69 36.5" // 망원경 앞쪽의 굵은 통. 끝을 자른다
const IL = "M74 10 V50 M24 62 H74 V73 H26 V84 H76"

/** 가운데 (cx, cy), 반지름 r의 네 갈래 별 */
function star(cx, cy, r) {
  const k = r * 0.2
  return `M${cx} ${cy - r} Q${cx + k} ${cy - k} ${cx + r} ${cy} Q${cx + k} ${cy + k} ${cx} ${cy + r} Q${cx - k} ${cy + k} ${cx - r} ${cy} Q${cx - k} ${cy - k} ${cx} ${cy - r} Z`
}

function wordmark(ink, starColor) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="14 4 252 88" role="img" aria-label="별볼일">
<g fill="none" stroke="${ink}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
<path d="${BYEOL}"/>
<g transform="translate(92 0)"><path d="${BOL}"/><path d="${BOL_LENS}" stroke-width="11" stroke-linecap="butt"/></g>
<g transform="translate(184 0)"><circle cx="36" cy="30" r="15"/><path d="${IL}"/></g>
</g>
<path transform="translate(92 0)" d="${star(84, 22, 7)}" fill="${starColor}"/>
</svg>
`
}

/**
 * 앱 아이콘. weight는 획 굵기, glyphScale은 타일 대비 글자 크기, shape는 타일 모양이다.
 * rounded: 둥근 타일(투명한 모서리), square: 네모를 꽉 채움(iOS와 maskable은 기기가 잘라 쓴다)
 */
function mark({ weight = 8, glyphScale = 0.86, shape = "rounded", dots = true } = {}) {
  const lens = weight + 4
  const r = 9 + (weight - 8)
  const tile = shape === "rounded" ? `<rect width="100" height="100" rx="22" fill="url(#sky)"/>` : `<rect width="100" height="100" fill="url(#sky)"/>`
  const specks = dots
    ? `<circle cx="14" cy="88" r="1" fill="${INK}" opacity=".6"/><circle cx="90" cy="60" r="1.1" fill="${INK}" opacity=".7"/>`
    : ""
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${SKY_TOP}"/><stop offset="1" stop-color="${SKY_BOTTOM}"/></linearGradient></defs>
${tile}${specks}
<g transform="translate(50 50) scale(${glyphScale}) translate(-54.5 -47)">
<g fill="none" stroke="${INK}" stroke-linecap="round" stroke-linejoin="round">
<path d="${BOL}" stroke-width="${weight}"/><path d="${BOL_LENS}" stroke-width="${lens}" stroke-linecap="butt"/>
</g>
<path d="${star(84, 22, r)}" fill="${STAR}"/>
</g>
</svg>
`
}

/** 작은 크기(파비콘)용. 획을 굵게 하고 점 같은 잔별을 뺀다 */
const SMALL_MARK = mark({ weight: 10, dots: false })

async function renderPng(page, svg, size) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(
    `<html><body style="margin:0;background:transparent"><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}" width="${size}" height="${size}" style="display:block"></body></html>`,
  )
  await page.locator("img").evaluate((img) => img.decode())
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } })
}

/** PNG를 그대로 담은 ICO. Windows Vista 이후와 모든 주요 브라우저가 읽는다 */
function ico(images) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = 6 + 16 * images.length
  const entries = images.map(({ size, png }) => {
    const entry = Buffer.alloc(16)
    entry.writeUInt8(size >= 256 ? 0 : size, 0)
    entry.writeUInt8(size >= 256 ? 0 : size, 1)
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(png.length, 8)
    entry.writeUInt32LE(offset, 12)
    offset += png.length
    return entry
  })
  return Buffer.concat([header, ...entries, ...images.map(({ png }) => png)])
}

const files = {
  "icon.svg": SMALL_MARK,
  "icons/mark.svg": mark(),
  "icons/wordmark.svg": wordmark(INK, STAR),
  "icons/wordmark-ink.svg": wordmark(INK_DARK, STAR_ON_LIGHT),
}
for (const [name, svg] of Object.entries(files)) {
  await writeFile(path.join(PUBLIC, name), svg)
}

const browser = await chromium.launch()
const page = await browser.newPage({ deviceScaleFactor: 1 })
try {
  const pngs = {
    "icons/icon-192.png": await renderPng(page, mark(), 192),
    "icons/icon-512.png": await renderPng(page, mark(), 512),
    // maskable은 가운데 80% 원 안이 안전 영역이다. 글자를 그만큼 줄인다
    "icons/icon-maskable-512.png": await renderPng(page, mark({ shape: "square", glyphScale: 0.66 }), 512),
    "icons/apple-touch-icon.png": await renderPng(page, mark({ shape: "square" }), 180),
  }
  for (const [name, png] of Object.entries(pngs)) {
    await writeFile(path.join(PUBLIC, name), png)
  }
  const small = []
  for (const size of [16, 32, 48]) {
    small.push({ size, png: await renderPng(page, SMALL_MARK, size) })
  }
  await writeFile(path.join(PUBLIC, "favicon.ico"), ico(small))
  console.log([...Object.keys(files), ...Object.keys(pngs), "favicon.ico"].join("\n"))
} finally {
  await browser.close()
}
