"use client"

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { copula, poseAt, whyStory, type WhyPose, type WhyStory } from "@/lib/tonight/why-window"
import { hourOf, windowText } from "@/lib/tonight/time"
import type { NightHour, NightPlace } from "@/lib/tonight/types"
import { Sheet } from "./sheet"
import { NEAR_RIDGE, drawPerson, drawRidges, fillSky, readColors, ridgeY, setColor, type PersonPose, type SkyColors } from "./sky-figures"

/** 한 단계에서 커서가 움직이는 시간과 멈춰 있는 시간(초) */
const MOVE = 1.8
const HOLD = 2.4
const PER_STEP = MOVE + HOLD
/** 사람의 자세가 바뀔 때 겹쳐 바꾸는 시간(초) */
const POSE_FADE = 0.5

const ROW_LABELS = { dark: "어둠", cloud: "구름", moon: "달", best: "추천" } as const

const ease = (x: number) => 1 - (1 - x) ** 3
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value))

/** 재생을 시작한 지 `seconds`초 뒤의 단계와 막대 위 위치 */
function playhead(story: WhyStory, seconds: number): { step: number; position: number } {
  const last = story.steps.length - 1
  const step = Math.min(Math.floor(seconds / PER_STEP), last)
  const from = step === 0 ? 0 : story.steps[step - 1].to
  const to = story.steps[step].to
  const within = seconds - step * PER_STEP
  return { step, position: from + (to - from) * ease(clamp(within / MOVE)) }
}

/** 칸 사이를 이어서 읽은 구름량(0~1). 칸의 가운데를 그 칸의 값으로 본다 */
function cloudAt(hours: readonly NightHour[], position: number): number {
  const at = position - 0.5
  const index = Math.floor(at)
  const value = (i: number) => hours[Math.min(hours.length - 1, Math.max(0, i))].cloudCover / 100
  return value(index) * (1 - (at - index)) + value(index + 1) * (at - index)
}

/** 그림의 별. 위치(0~1), 어두운 정도(0 밝은 별 ~ 1 희미한 별), 색 */
const STARS = (() => {
  let state = 9
  const next = () => (state = (state * 16807) % 2147483647) / 2147483647
  return Array.from({ length: 220 }, () => ({ x: next(), y: next() * 0.8, faint: next(), tone: next() < 0.6 ? ("ink" as const) : ("ink2" as const) }))
})()
const PUFFS = (() => {
  let state = 4
  const next = () => (state = (state * 16807) % 2147483647) / 2147483647
  return Array.from({ length: 12 }, () => ({ x: next(), y: 0.1 + next() * 0.5, r: 0.14 + next() * 0.16, speed: 0.02 + next() * 0.03 }))
})()

/** 막대 위 `position` 시각의 하늘. 남은 밝기, 달, 구름, 별, 능선과 그 시각에 사람이 하는 일을 그린다 */
function drawScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  place: NightPlace,
  position: number,
  seconds: number,
  persons: Array<[PersonPose, number]>,
  color: SkyColors,
) {
  const { hours } = place
  const darkFrom = hours.findIndex((hour) => hour.dark)
  const darkTo = hours.length - [...hours].reverse().findIndex((hour) => hour.dark)
  const dusk = darkFrom > 0 ? clamp(1 - position / darkFrom) : 0
  const dawn = darkTo < hours.length ? clamp((position - darkTo) / Math.max(1, hours.length - darkTo)) : 0
  const light = Math.max(dusk, dawn)
  ctx.globalAlpha = 1
  fillSky(ctx, width, height, color)
  if (light > 0) {
    setColor(ctx, "fillStyle", color.ink3, "#8e95ad")
    ctx.globalAlpha = light * 0.35
    ctx.fillRect(0, 0, width, height)
  }

  // 달: 지는 달은 서쪽(왼쪽) 지평선으로, 뜨는 달은 동쪽(오른쪽)에서 올라온다
  const index = Math.min(hours.length - 1, Math.max(0, Math.floor(position)))
  let wash = 0
  if (hours[index].moonUp) {
    const up = hours.flatMap((hour, i) => (hour.moonUp ? [i] : []))
    const sets = up[up.length - 1] + 1
    const rises = up[0]
    const setting = sets < hours.length && rises === 0
    const rising = rises > 0
    const altitude = setting ? clamp((sets - position) / 3) : rising ? clamp((position - rises) / 3) : 0.8
    const moonX = setting ? width * (0.12 + 0.3 * altitude) : rising ? width * (0.88 - 0.3 * altitude) : width * 0.5
    const moonY = height * 0.84 - height * 0.62 * altitude
    const glow = Math.max(0.15, place.moonBrightness)
    wash = 0.6 * glow * Math.max(altitude, 0.3)
    // 달무리: 가운데서 바깥으로 옅어진다. 모르는 색 표기면 기본 색으로 그린다
    const halo = (tone: string) => {
      const gradient = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, height * 0.7)
      gradient.addColorStop(0, tone)
      gradient.addColorStop(1, "transparent")
      return gradient
    }
    try {
      ctx.fillStyle = halo(color.ink2)
    } catch {
      ctx.fillStyle = halo("#c3c8d8")
    }
    ctx.globalAlpha = 0.25 * glow
    ctx.fillRect(0, 0, width, height)
    setColor(ctx, "fillStyle", color.ink, "#f5f3ec")
    ctx.globalAlpha = 1
    ctx.beginPath()
    ctx.arc(moonX, moonY, Math.max(6, height * 0.04), 0, Math.PI * 2)
    ctx.fill()
  }

  const cloud = cloudAt(hours, position)
  const visible = clamp(1 - light * 1.3) * (1 - wash * 0.8)
  for (const star of STARS) {
    const alpha = clamp((visible - star.faint * 0.85) * 2.5) * (1 - cloud * 0.9)
    if (alpha <= 0.02) continue
    setColor(ctx, "fillStyle", color[star.tone], "#f5f3ec")
    ctx.globalAlpha = alpha
    ctx.beginPath()
    ctx.arc(star.x * width, star.y * height, 0.5 + (1 - star.faint) * 1.2, 0, Math.PI * 2)
    ctx.fill()
  }

  // 구름: 구름량만큼 짙게, 천천히 흘러간다. 겹친 원 세 개로 가장자리를 흐린다
  setColor(ctx, "fillStyle", color.ink3, "#8e95ad")
  for (const puff of PUFFS) {
    const x = (((puff.x + seconds * puff.speed) % 1.3) - 0.15) * width
    const y = puff.y * height
    for (const [scale, alpha] of [[1, 0.12], [0.7, 0.14], [0.45, 0.16]] as const) {
      ctx.globalAlpha = alpha * cloud
      ctx.beginPath()
      ctx.ellipse(x, y, puff.r * width * scale, puff.r * width * scale * 0.45, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  ctx.globalAlpha = 1
  drawRidges(ctx, width, height, color)
  const standX = width * 0.8
  const size = Math.max(20, height * 0.13)
  for (const [pose, alpha] of persons) {
    if (alpha <= 0) continue
    ctx.globalAlpha = alpha
    drawPerson(ctx, pose, standX, ridgeY(standX, width, height, NEAR_RIDGE) + 2, size, width * 0.4, height * 0.2, color)
  }
  ctx.globalAlpha = 1
}

const prefersStill = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** 막대 위 위치를 "23:40"처럼 읽는다. 첫 칸의 시각에서 위치만큼 더한다 */
function clockAt(hours: readonly NightHour[], position: number): string {
  const ms = Date.parse(hours[0].time) + position * 3_600_000
  return new Date(ms + 9 * 3_600_000).toISOString().slice(11, 16)
}

/**
 * 추천 시간을 왜 골랐는지 하룻밤을 훑으며 보여 주는 시트. 저녁부터 커서가 움직이며 어둠, 구름, 달 줄이 하나씩 켜지고,
 * 마지막에 추천 시간이 금색으로 찬다. 위의 하늘 그림은 그 시각의 하늘이고, 능선 위의 사람도 그 시각에 맞게 움직인다.
 * 열 때 한 번 재생하고 멈춘다. 움직임을 줄이도록 설정한 기기에서는 단계마다 멈춘 장면만 보인다.
 */
export function WhyWindowSheet({ place, onClose }: { place: NightPlace; onClose: () => void }) {
  const story = useMemo(() => whyStory(place), [place])
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const cursorRef = useRef<HTMLDivElement>(null)
  const bestRef = useRef<HTMLDivElement>(null)
  const clockRef = useRef<HTMLSpanElement>(null)
  const [step, setStep] = useState(0)
  /** 재생을 다시 시작할 시점(초). 단계 버튼과 다시 보기가 바꾼다 */
  // 움직임을 줄인 기기에서는 처음부터 마지막 장면을 보여 준다
  const [from, setFrom] = useState<{ seconds: number; at: number }>(() => ({
    seconds: prefersStill() && story ? story.steps.length * PER_STEP - 0.001 : 0,
    at: 0,
  }))

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!story || !canvas || !ctx) return
    const still = prefersStill()
    const total = story.steps.length * PER_STEP
    const began = performance.now()
    let width = 0
    let height = 0
    let frame = 0
    let pose: WhyPose = poseAt(place.hours, story.best, playhead(story, from.seconds).position)
    let lastPose = pose
    let poseSince = -Infinity
    let shownStep = -1

    const render = (now: number) => {
      const seconds = still ? from.seconds : Math.min(total, from.seconds + (now - began) / 1000)
      const head = playhead(story, seconds)
      if (head.step !== shownStep) {
        shownStep = head.step
        setStep(head.step)
      }
      const next = poseAt(place.hours, story.best, head.position)
      if (next !== pose) {
        lastPose = pose
        pose = next
        poseSince = seconds
      }
      const fade = still ? 1 : clamp((seconds - poseSince) / POSE_FADE)
      const fraction = head.position / place.hours.length
      cursorRef.current?.style.setProperty("--at", String(fraction))
      const [first, last] = story.best
      const fill = story.steps[head.step].key === "best" ? clamp((head.position - first) / (last + 1 - first)) : 0
      bestRef.current?.style.setProperty("--fill", String(fill))
      if (clockRef.current) clockRef.current.textContent = clockAt(place.hours, head.position)
      if (width > 0 && height > 0) {
        drawScene(ctx, width, height, place, head.position, seconds, [[lastPose, 1 - fade], [pose, fade]], readColors(canvas))
      }
    }
    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      render(performance.now())
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    if (!still) {
      const loop = (now: number) => {
        render(now)
        frame = requestAnimationFrame(loop)
      }
      frame = requestAnimationFrame(loop)
    }
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [story, place, from])

  if (!story || !place.bestWindow) return null
  const hours = place.hours
  const still = prefersStill()
  const jump = (index: number) => setFrom({ seconds: still ? (index + 1) * PER_STEP - 0.001 : index * PER_STEP, at: Date.now() })
  const current = story.steps[step]
  // 이웃 칸과 1px 겹쳐서 칸 사이에 틈이 보이지 않게 한다
  const cell = (index: number): CSSProperties => ({ left: `${(index / hours.length) * 100}%`, width: `calc(${100 / hours.length}% + 1px)` })

  return (
    <Sheet title={`왜 ${copula(windowText(place.bestWindow))}?`} onClose={onClose}>
      <div className="ww">
        <div className="ww-sky">
          <canvas ref={canvasRef} aria-hidden="true" />
          <span className="ww-clock" ref={clockRef} aria-hidden="true" />
        </div>
        <p className="ww-say" aria-live="polite">
          {current.text}
          <small>{current.note}</small>
        </p>
        <div className="ww-rows">
          {story.steps.map((item, index) => (
            <div key={item.key} className={`ww-row ${item.key}`} data-off={index > step || undefined}>
              <span>{ROW_LABELS[item.key]}</span>
              <div className="ww-track">
                {item.key === "best" ? (
                  <div
                    ref={bestRef}
                    className="ww-fill"
                    style={{ left: `${(story.best[0] / hours.length) * 100}%`, width: `${((story.best[1] + 1 - story.best[0]) / hours.length) * 100}%` }}
                  />
                ) : (
                  hours.map((hour, i) => {
                    if (item.key === "dark") return <i key={hour.time} className={hour.dark ? "on" : "dim"} style={cell(i)} />
                    if (item.key === "moon") return hour.moonUp ? <i key={hour.time} className="on" style={cell(i)} /> : null
                    // 겹친 1px이 진해지지 않도록 투명도 대신 바탕색과 섞은 불투명한 색으로 칠한다
                    return <i key={hour.time} style={{ ...cell(i), background: `color-mix(in oklch, var(--cloud) ${hour.cloudCover}%, var(--night-2))` }} />
                  })
                )}
              </div>
            </div>
          ))}
          <div className="ww-cursor" ref={cursorRef} aria-hidden="true" />
        </div>
        <div className="ww-axis" aria-hidden="true">
          {hours.map((hour, i) =>
            hourOf(hour.time) % 3 === 0 ? (
              <b key={hour.time} style={{ left: `${(i / hours.length) * 100}%` }}>
                {hourOf(hour.time)}시
              </b>
            ) : null,
          )}
        </div>
        <div className="ww-foot">
          <div className="ww-steps" role="group" aria-label="단계">
            {story.steps.map((item, index) => (
              <button
                key={item.key}
                type="button"
                aria-label={`${index + 1}단계 ${ROW_LABELS[item.key]}`}
                aria-current={index === step ? "step" : undefined}
                onClick={() => jump(index)}
              >
                <span>{index + 1}</span>
              </button>
            ))}
          </div>
          <button type="button" className="btn" onClick={() => jump(still ? story.steps.length - 1 : 0)}>
            다시 보기
          </button>
        </div>
      </div>
    </Sheet>
  )
}
