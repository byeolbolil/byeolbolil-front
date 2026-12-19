/**
 * 별 보기 안내 페이지마다의 미리보기 그림(1200×630)을 만든다. 바탕과 별은 `scripts/render-og.mjs`의 기본 그림과 같은 모양이고,
 * 가운데에 그 안내의 제목(h1)을 크게 적는다. 머리 사진을 쓰지 않는 것은 CC BY-SA 사진을 잘라 붙이면 고친 그림이 되기
 * 때문이다. 제목은 `lib/guides/content.ts`의 h1과 같아야 한다. 안내를 더하거나 제목을 바꾸면 다시 만든다.
 *
 *     node scripts/render-guide-og.mjs
 *
 * 만드는 파일: public/guide/og-{slug}.png와 public/guide/og-index.png (`lib/guides/meta.ts`가 가리킨다)
 * Playwright의 Chromium으로 그리며, 글꼴(Noto Sans KR, SIL Open Font License 1.1)을 받으려고 인터넷이 필요하다.
 */
import path from "node:path"
import { chromium } from "playwright"

const ROOT = path.resolve(import.meta.dirname, "..")
const CARDS = [
  ["index", "별 보기 안내", "처음 가는 날부터 스마트폰 별 사진까지"],
  ["first-night", "처음 별 보러 간다면", "구름, 달, 장소, 시간"],
  ["when-to-go", "별 보기 좋은 날 고르는 법", "구름, 달, 어둠으로 보는 등급"],
  ["phone-photo", "스마트폰으로 별 사진 찍는 법", "갤럭시와 아이폰 설정"],
  ["galaxy", "갤럭시로 별 사진 찍는 법", "천체 사진, 천체 인물 사진, 별 궤적"],
  ["iphone", "아이폰으로 별 사진 찍는 법", "야간 모드, 노출 시간, 타임랩스"],
  ["ai", "AI에게 별 보러 갈 곳 물어보기", "Claude와 ChatGPT에 별볼일 연결하기"],
]

function rng(seed) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

function stars(seed) {
  const rand = rng(seed)
  let out = ""
  for (let i = 0; i < 340; i++) {
    const x = rand() * 1200
    const y = rand() * 520
    const big = rand()
    const r = big > 0.96 ? 2.6 : big > 0.8 ? 1.9 : 1.2
    const fade = 1 - Math.max(0, y - 300) / 320
    const o = (0.55 + rand() * 0.45) * fade
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="#F1ECE2" opacity="${o.toFixed(2)}"/>`
    if (r > 2) out += `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" d="M0 -9 Q1 -1 9 0 Q1 1 0 9 Q-1 1 -9 0 Q-1 -1 0 -9Z" fill="#FFD27A" opacity="${(o * 0.9).toFixed(2)}"/>`
  }
  return out
}

function html(title, sub, seed) {
  return `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;700&display=block" rel="stylesheet">
<style>
html,body{margin:0;background:#030511}
.c{position:relative;width:1200px;height:630px;overflow:hidden;
 background:
  radial-gradient(ellipse 900px 260px at 50% 100%, rgba(255,170,100,.45), transparent 70%),
  radial-gradient(ellipse 700px 420px at 50% 0%, rgba(70,78,170,.35), transparent 70%),
  linear-gradient(#050818 0%, #0d1236 55%, #1c1a45 85%, #3a2a4a 100%)}
svg.bg{position:absolute;inset:0}
.t{position:absolute;left:0;right:0;top:220px;text-align:center;color:#F1ECE2;font:700 64px 'Noto Sans KR',sans-serif;text-shadow:0 2px 24px rgba(3,5,17,.8)}
.s{position:absolute;left:0;right:0;top:322px;text-align:center;color:#C9C6D8;font:400 34px 'Noto Sans KR',sans-serif;text-shadow:0 2px 24px rgba(3,5,17,.8)}
.k{position:absolute;left:0;right:0;top:150px;text-align:center;color:#FFD27A;font:700 28px 'Noto Sans KR',sans-serif;letter-spacing:.04em}
</style></head><body><div class="c">
<svg class="bg" viewBox="0 0 1200 630" width="1200" height="630">
<defs><linearGradient id="band" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#9aa6ff" stop-opacity="0"/><stop offset=".5" stop-color="#b9b4ff" stop-opacity=".16"/><stop offset="1" stop-color="#9aa6ff" stop-opacity="0"/></linearGradient>
<filter id="blur"><feGaussianBlur stdDeviation="28"/></filter></defs>
<g filter="url(#blur)"><path d="M-80 470 L1280 90 L1280 230 L-80 600Z" fill="url(#band)"/></g>
${stars(seed)}
<path d="M0 560 L90 520 L170 548 L290 486 L380 530 L470 505 L560 545 L680 498 L790 540 L880 512 L1000 550 L1100 508 L1200 540 V630 H0Z" fill="#05071a"/>
<path d="M0 596 L140 574 L260 596 L420 566 L560 598 L720 570 L880 600 L1040 574 L1200 596 V630 H0Z" fill="#02030c"/>
</svg>
<div class="k">별볼일 별 보기 안내</div>
<div class="t">${title}</div>
<div class="s">${sub}</div></div></body></html>`
}

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
for (const [slug, title, sub] of CARDS) {
  await page.setContent(html(title, sub, 20261215 + slug.length), { waitUntil: "networkidle" })
  await page.evaluate(() => document.fonts.ready)
  const out = path.join(ROOT, "public", "guide", `og-${slug}.png`)
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1200, height: 630 } })
  console.log("wrote", out)
}
await browser.close()
