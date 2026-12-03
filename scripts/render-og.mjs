/**
 * 사이트 주소를 메신저에 붙일 때 나오는 기본 미리보기 그림(1200×630)을 만든다. 장소별 카드는 `app/og/`가 그리고, 이
 * 그림은 그 밖의 모든 주소(첫 화면 등)가 쓴다. 워드마크는 `scripts/render-icons.mjs`와 같은 도형이라 글꼴이 필요 없고,
 * 한 줄 문구만 Noto Sans KR(SIL Open Font License 1.1, Google Fonts)로 쓴다. 별 위치는 고정된 난수로 정해서 다시 만들어도
 * 그림이 같다. 카카오톡은 미리보기를 가운데 쪽으로 잘라 쓰므로 워드마크와 문구는 가운데 630px 안에 둔다.
 *
 *     node scripts/render-og.mjs
 *
 * 만드는 파일: public/og-default.png  (`app/layout.tsx`의 openGraph.images가 가리킨다)
 * Playwright의 Chromium으로 그리며, 글꼴을 받으려고 인터넷이 필요하다.
 */
import path from "node:path"
import { chromium } from "playwright"

const ROOT = path.resolve(import.meta.dirname, "..")
const OUT = path.join(ROOT, "public", "og-default.png")
const TAGLINE = "오늘 밤 별 보기 좋은 곳과 시간"

function rng(seed) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

function stars() {
  const rand = rng(20261202)
  let out = ""
  for (let i = 0; i < 340; i++) {
    const x = rand() * 1200
    const y = rand() * 520
    const big = rand()
    const r = big > 0.96 ? 2.6 : big > 0.8 ? 1.9 : 1.2
    const fade = 1 - Math.max(0, y - 300) / 320 // 지평선 쪽은 흐리게
    const o = (0.55 + rand() * 0.45) * fade
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="#F1ECE2" opacity="${o.toFixed(2)}"/>`
    if (r > 2) out += `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" d="M0 -9 Q1 -1 9 0 Q1 1 0 9 Q-1 1 -9 0 Q-1 -1 0 -9Z" fill="#FFD27A" opacity="${(o * 0.9).toFixed(2)}"/>`
  }
  return out
}

const html = `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@600&display=block" rel="stylesheet">
<style>
html,body{margin:0;background:#030511}
.c{position:relative;width:1200px;height:630px;overflow:hidden;
 background:
  radial-gradient(ellipse 900px 260px at 50% 100%, rgba(255,170,100,.45), transparent 70%),
  radial-gradient(ellipse 700px 420px at 50% 0%, rgba(70,78,170,.35), transparent 70%),
  linear-gradient(#050818 0%, #0d1236 55%, #1c1a45 85%, #3a2a4a 100%)}
svg.bg{position:absolute;inset:0}
.tag{position:absolute;left:0;right:0;top:352px;text-align:center;color:#F1ECE2;font:600 44px 'Noto Sans KR',sans-serif;letter-spacing:.01em;text-shadow:0 2px 24px rgba(3,5,17,.8)}
</style></head><body><div class="c">
<svg class="bg" viewBox="0 0 1200 630" width="1200" height="630">
<defs><linearGradient id="band" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#9aa6ff" stop-opacity="0"/><stop offset=".5" stop-color="#b9b4ff" stop-opacity=".16"/><stop offset="1" stop-color="#9aa6ff" stop-opacity="0"/></linearGradient>
<filter id="blur"><feGaussianBlur stdDeviation="28"/></filter></defs>
<g filter="url(#blur)"><path d="M-80 470 L1280 90 L1280 230 L-80 600Z" fill="url(#band)"/></g>
${stars()}
<path d="M0 560 L90 520 L170 548 L290 486 L380 530 L470 505 L560 545 L680 498 L790 540 L880 512 L1000 550 L1100 508 L1200 540 V630 H0Z" fill="#05071a"/>
<path d="M0 596 L140 574 L260 596 L420 566 L560 598 L720 570 L880 600 L1040 574 L1200 596 V630 H0Z" fill="#02030c"/>
<g transform="translate(600 225) scale(2.3) translate(-139 -47)" fill="none" stroke="#F1ECE2" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
<path d="M22 14 V46 H44 V14 M22 32 H44 M74 12 V50 M58 25 H74 M58 37 H74 M24 60 H74 V72 H26 V84 H76"/>
<g transform="translate(92 0)"><path d="M26 10 V30 H56 V10 M26 20 H56 M18 50 H82 M24 62 H74 V73 H26 V84 H76 M50 50 L64 40"/><path d="M62 41.5 L69 36.5" stroke-width="11" stroke-linecap="butt"/></g>
<g transform="translate(184 0)"><circle cx="36" cy="30" r="15"/><path d="M74 10 V50 M24 62 H74 V73 H26 V84 H76"/></g>
<path transform="translate(92 0)" d="M84 15 Q85.4 20.6 91 22 Q85.4 23.4 84 29 Q82.6 23.4 77 22 Q82.6 20.6 84 15 Z" fill="#FFD27A" stroke="none"/>
</g></svg>
<div class="tag">${TAGLINE}</div></div></body></html>`

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.setContent(html, { waitUntil: "networkidle" })
await page.evaluate(() => document.fonts.ready)
await page.screenshot({ path: OUT, clip: { x: 0, y: 0, width: 1200, height: 630 } })
await browser.close()
console.log("wrote", OUT)
