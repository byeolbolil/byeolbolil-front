"use client"

import { useEffect, useRef } from "react"
import type { NightApiError } from "@/lib/tonight/api"

/** 일주운동 그림의 별 하나. 회전 중심에서 떨어진 정도(0~1), 처음 각도(라디안), 밝기(0~1), 색. 금색은 너무 화려해서 쓰지 않는다 */
interface TrailStar {
  distance: number
  angle: number
  brightness: number
  tone: "ink" | "ink2"
}

/** 같은 그림이 매번 나오도록 씨앗을 고정한 난수(Park–Miller) */
function seeded(seed: number): () => number {
  let state = seed
  return () => (state = (state * 16807) % 2147483647) / 2147483647
}

const TRAIL_STARS: readonly TrailStar[] = (() => {
  const next = seeded(7)
  return Array.from({ length: 280 }, (): TrailStar => {
    const distance = next() ** 0.7
    const angle = next() * Math.PI * 2
    const brightness = next() ** 3
    const pick = next()
    return { distance, angle, brightness, tone: pick < 0.6 ? "ink" : "ink2" }
  })
})()

/** 궤적이 다 자라는 데 걸리는 시간(초). 그 뒤로는 길이를 유지한 채 돌기만 한다 */
const GROW_SECONDS = 7.2
/** 하늘이 도는 빠르기(라디안/초). 실제 하늘(시간당 15도)보다 훨씬 빠르게 해서 기다리는 몇 초 안에 움직임이 보인다 */
const SPIN = 0.02

/** 그림에 쓰는 토큰 색. 빨간 화면 모드에서도 토큰을 따라 바뀐다 */
interface SkyColors {
  top: string
  ground: string
  far: string
  near: string
  ink: string
  ink2: string
}

/** 토큰을 읽는다. 값이 없으면 기본 테마의 색을 쓴다 */
function readColors(element: Element): SkyColors {
  const style = getComputedStyle(element)
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback
  return {
    top: read("--night-3", "#1d2440"),
    ground: read("--night-0", "#070a18"),
    far: read("--night-1", "#0c1124"),
    near: read("--shade", "#04060f"),
    ink: read("--ink", "#f5f3ec"),
    ink2: read("--ink-2", "#c3c8d8"),
  }
}

/** 캔버스가 모르는 색 표기(오래된 브라우저의 oklch)는 대입이 무시되므로, 먼저 기본 색을 넣어 둔다 */
function setColor(ctx: CanvasRenderingContext2D, key: "fillStyle" | "strokeStyle", color: string, fallback: string) {
  ctx[key] = fallback
  ctx[key] = color
}

/** 능선의 높이. 긴 물결과 짧은 물결을 겹쳐 산처럼 보이게 한다 */
function ridgeY(x: number, width: number, height: number, base: number, phase: number, phase2: number, amplitude: number) {
  return (
    height * base -
    Math.sin((x / width) * 3.1 + phase) * height * amplitude -
    Math.sin((x / width) * 8.7 + phase2) * height * amplitude * 0.35
  )
}

function fillRidge(ctx: CanvasRenderingContext2D, width: number, height: number, base: number, phase: number, phase2: number, amplitude: number) {
  ctx.beginPath()
  ctx.moveTo(0, height)
  for (let x = 0; x <= width + 8; x += 8) ctx.lineTo(x, ridgeY(x, width, height, base, phase, phase2, amplitude))
  ctx.lineTo(width, height)
  ctx.fill()
}

/** 능선 위에 삼각대를 세우고 옆에 선 사람. 카메라는 (aimX, aimY)를 향한다 */
function drawPhotographer(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, aimX: number, aimY: number) {
  const tripodX = x + s * 0.62
  const tripodTop = y - s * 0.62
  ctx.lineCap = "round"
  ctx.lineWidth = s * 0.09
  for (const spread of [-0.2, 0.02, 0.22]) {
    ctx.beginPath()
    ctx.moveTo(tripodX, tripodTop)
    ctx.lineTo(tripodX + spread * s, y + 1)
    ctx.stroke()
  }
  ctx.save()
  ctx.translate(tripodX, tripodTop)
  ctx.rotate(Math.atan2(aimY - tripodTop, aimX - tripodX))
  ctx.fillRect(-s * 0.08, -s * 0.09, s * 0.3, s * 0.18)
  ctx.restore()
  ctx.beginPath()
  ctx.arc(x, y - s * 0.9, s * 0.12, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.roundRect(x - s * 0.13, y - s * 0.76, s * 0.26, s * 0.46, s * 0.08)
  ctx.fill()
  ctx.lineWidth = s * 0.1
  ctx.beginPath()
  ctx.moveTo(x - s * 0.06, y - s * 0.34)
  ctx.lineTo(x - s * 0.1, y + 1)
  ctx.moveTo(x + s * 0.06, y - s * 0.34)
  ctx.lineTo(x + s * 0.1, y + 1)
  ctx.moveTo(x + s * 0.1, y - s * 0.66)
  ctx.lineTo(tripodX - s * 0.04, tripodTop + s * 0.02)
  ctx.stroke()
}

function skyGradient(ctx: CanvasRenderingContext2D, width: number, height: number, top: string, ground: string) {
  const gradient = ctx.createRadialGradient(width / 2, -height * 0.2, 0, width / 2, -height * 0.2, Math.max(width, height) * 1.1)
  gradient.addColorStop(0, top)
  gradient.addColorStop(0.75, ground)
  return gradient
}

/** 기다린 지 seconds초 된 하늘을 그린다 */
function drawTrails(ctx: CanvasRenderingContext2D, width: number, height: number, seconds: number, color: SkyColors) {
  ctx.globalAlpha = 1
  try {
    ctx.fillStyle = skyGradient(ctx, width, height, color.top, color.ground)
  } catch {
    // addColorStop은 모르는 색 표기에 예외를 던진다
    ctx.fillStyle = skyGradient(ctx, width, height, "#1d2440", "#070a18")
  }
  ctx.fillRect(0, 0, width, height)

  // 회전 중심은 카드 위쪽 가운데. 궤적은 처음 GROW_SECONDS 동안 자란다
  const pivotX = width * 0.5
  const pivotY = Math.max(height * 0.07, 16)
  const reach = Math.hypot(width, height) * 0.9
  const length = 0.03 + Math.min(seconds / GROW_SECONDS, 1) * 0.6
  ctx.lineCap = "round"
  for (const star of TRAIL_STARS) {
    const start = star.angle - seconds * SPIN
    setColor(ctx, "strokeStyle", color[star.tone], "#f5f3ec")
    ctx.globalAlpha = 0.18 + 0.6 * star.brightness
    ctx.lineWidth = 0.6 + 1.3 * star.brightness
    ctx.beginPath()
    ctx.arc(pivotX, pivotY, 10 + star.distance * reach, start, start + length)
    ctx.stroke()
  }

  // 먼 산, 가까운 산, 그 위에서 카메라를 세운 사람
  ctx.globalAlpha = 1
  setColor(ctx, "fillStyle", color.far, "#0c1124")
  fillRidge(ctx, width, height, 0.86, 2.1, 0.7, 0.045)
  setColor(ctx, "fillStyle", color.near, "#04060f")
  setColor(ctx, "strokeStyle", color.near, "#04060f")
  fillRidge(ctx, width, height, 0.93, 4.6, 2.3, 0.03)
  // 가운데 문구(폭 약 300px)에 닿지 않게 오른쪽으로 비켜 선다
  const figure = Math.max(22, height * 0.095)
  const standX = Math.min(Math.max(width * 0.8, width / 2 + 150), width - figure * 0.95)
  const standY = ridgeY(standX, width, height, 0.93, 4.6, 2.3, 0.03) + 2
  drawPhotographer(ctx, standX, standY, figure, pivotX, pivotY)
}

/**
 * 추천을 받아 오는 동안의 자리 표시. 캐시가 비어 있으면 첫 요청이 몇 초 걸린다.
 * 기다리는 동안 장노출 별사진이 찍혀 가듯 별의 일주운동 궤적이 자란다. 움직임을 줄이도록 설정한 기기에서는 다 자란 사진 한 장만 보인다.
 */
export function NightSkeleton() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const began = performance.now()
    let width = 0
    let height = 0
    let frame = 0

    const draw = (now: number) => {
      if (width === 0 || height === 0) return
      drawTrails(ctx, width, height, still ? GROW_SECONDS : (now - began) / 1000, readColors(canvas))
    }
    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      draw(performance.now())
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    if (!still) {
      const loop = (now: number) => {
        draw(now)
        frame = requestAnimationFrame(loop)
      }
      frame = requestAnimationFrame(loop)
    }
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <div className="skeleton" role="status" aria-live="polite">
      <div className="sky">
        <canvas ref={canvasRef} aria-hidden="true" />
        <span>
          오늘 밤 하늘을 살펴보는 중이에요.
          <br />
          처음에는 몇 초 걸릴 수 있어요.
        </span>
      </div>
      <div className="tonight-body" aria-hidden="true">
        <div className="bar" style={{ width: "45%", height: 26 }} />
        <div className="bar" style={{ height: 52 }} />
        <div className="bar" style={{ width: "80%" }} />
      </div>
    </div>
  )
}

function describe(error: NightApiError): string {
  if (error.status === 0) return "인터넷 연결을 확인한 뒤 다시 시도해 주세요."
  if (error.status === 503) return "날씨 예보를 받아 오지 못했어요. 잠시 뒤에 다시 시도해 주세요."
  if (error.status >= 500) return "서버에 문제가 생겼어요. 잠시 뒤에 다시 시도해 주세요."
  return error.message
}

/**
 * 추천을 받지 못했을 때. 이전에 받은 추천을 대신 보여주지 않는다. 지난 예보를 지금 것처럼 보이게 하지 않기 위해서다.
 */
export function NightError({ error, onRetry }: { error: NightApiError; onRetry: () => void }) {
  return (
    <article className="tonight" role="alert">
      <div className="tonight-body">
        <div className="bigtime">추천을 불러오지 못했어요</div>
        <p className="calm">{describe(error)}</p>
        <div className="actions">
          <button type="button" className="btn primary" onClick={onRetry}>
            다시 시도
          </button>
        </div>
      </div>
    </article>
  )
}
