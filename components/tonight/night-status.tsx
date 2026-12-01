"use client"

import { useEffect, useRef } from "react"
import type { NightApiError } from "@/lib/tonight/api"
import { NEAR_RIDGE, drawPerson, drawRidges, fillSky, readColors, ridgeY, setColor, type SkyColors } from "./sky-figures"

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

/** 기다린 지 seconds초 된 하늘을 그린다 */
function drawTrails(ctx: CanvasRenderingContext2D, width: number, height: number, seconds: number, color: SkyColors) {
  ctx.globalAlpha = 1
  fillSky(ctx, width, height, color)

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
  drawRidges(ctx, width, height, color)
  // 가운데 문구(폭 약 300px)에 닿지 않게 오른쪽으로 비켜 선다
  const figure = Math.max(22, height * 0.095)
  const standX = Math.min(Math.max(width * 0.8, width / 2 + 150), width - figure * 0.95)
  const standY = ridgeY(standX, width, height, NEAR_RIDGE) + 2
  drawPerson(ctx, "stand", standX, standY, figure, pivotX, pivotY, color)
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
