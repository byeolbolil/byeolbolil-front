/**
 * 캔버스로 그리는 밤하늘 그림의 공통 부품. 기다리는 동안의 별 궤적과 추천 시간 도움말이 같은 능선과 사람을 쓴다.
 * 색은 모두 토큰에서 읽어서 빨간 화면 모드에서도 같이 바뀐다.
 */
import type { WhyPose } from "@/lib/tonight/why-window"

/** 그림에 쓰는 토큰 색 */
export interface SkyColors {
  top: string
  ground: string
  far: string
  near: string
  ink: string
  ink2: string
  ink3: string
  star: string
}

/** 토큰을 읽는다. 값이 없으면 기본 테마의 색을 쓴다 */
export function readColors(element: Element): SkyColors {
  const style = getComputedStyle(element)
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback
  return {
    top: read("--night-3", "#1d2440"),
    ground: read("--night-0", "#070a18"),
    far: read("--night-1", "#0c1124"),
    near: read("--shade", "#04060f"),
    ink: read("--ink", "#f5f3ec"),
    ink2: read("--ink-2", "#c3c8d8"),
    ink3: read("--ink-3", "#8e95ad"),
    star: read("--star", "#f0d47c"),
  }
}

/** 캔버스가 모르는 색 표기(오래된 브라우저의 oklch)는 대입이 무시되므로, 먼저 기본 색을 넣어 둔다 */
export function setColor(ctx: CanvasRenderingContext2D, key: "fillStyle" | "strokeStyle", color: string, fallback: string) {
  ctx[key] = fallback
  ctx[key] = color
}

/** 위에서 아래로 밝아지는 밤하늘. addColorStop은 모르는 색 표기에 예외를 던지므로 그때는 기본 색으로 그린다 */
export function fillSky(ctx: CanvasRenderingContext2D, width: number, height: number, color: SkyColors) {
  const make = (top: string, ground: string) => {
    const gradient = ctx.createRadialGradient(width / 2, -height * 0.2, 0, width / 2, -height * 0.2, Math.max(width, height) * 1.1)
    gradient.addColorStop(0, top)
    gradient.addColorStop(0.75, ground)
    return gradient
  }
  try {
    ctx.fillStyle = make(color.top, color.ground)
  } catch {
    ctx.fillStyle = make("#1d2440", "#070a18")
  }
  ctx.fillRect(0, 0, width, height)
}

/** 능선 한 겹의 모양 */
export interface Ridge {
  /** 화면 높이에 대한 평균 높이(0 위, 1 아래) */
  base: number
  phase: number
  phase2: number
  /** 화면 높이에 대한 물결 크기 */
  amplitude: number
}

export const FAR_RIDGE: Ridge = { base: 0.86, phase: 2.1, phase2: 0.7, amplitude: 0.045 }
export const NEAR_RIDGE: Ridge = { base: 0.93, phase: 4.6, phase2: 2.3, amplitude: 0.03 }

/** 능선의 높이. 긴 물결과 짧은 물결을 겹쳐 산처럼 보이게 한다 */
export function ridgeY(x: number, width: number, height: number, ridge: Ridge): number {
  return (
    height * ridge.base -
    Math.sin((x / width) * 3.1 + ridge.phase) * height * ridge.amplitude -
    Math.sin((x / width) * 8.7 + ridge.phase2) * height * ridge.amplitude * 0.35
  )
}

export function fillRidge(ctx: CanvasRenderingContext2D, width: number, height: number, ridge: Ridge) {
  ctx.beginPath()
  ctx.moveTo(0, height)
  for (let x = 0; x <= width + 8; x += 8) ctx.lineTo(x, ridgeY(x, width, height, ridge))
  ctx.lineTo(width, height)
  ctx.fill()
}

/** 먼 산과 가까운 산 두 겹 */
export function drawRidges(ctx: CanvasRenderingContext2D, width: number, height: number, color: SkyColors) {
  setColor(ctx, "fillStyle", color.far, "#0c1124")
  fillRidge(ctx, width, height, FAR_RIDGE)
  setColor(ctx, "fillStyle", color.near, "#04060f")
  fillRidge(ctx, width, height, NEAR_RIDGE)
}

/** 사람이 하는 일. `stand`는 삼각대 옆에 서서 기다리는 기본 모습이다 */
export type PersonPose = "stand" | WhyPose

/**
 * 능선 위의 사람과 삼각대. (x, y)는 사람의 발 아래, size는 키에 가까운 크기, (aimX, aimY)는 카메라와 손가락이 향하는 곳이다.
 * 채우는 색은 가까운 능선과 같아서 실루엣으로 보인다. 휴대폰 화면만 글자 색으로 빛난다.
 */
export function drawPerson(
  ctx: CanvasRenderingContext2D,
  pose: PersonPose,
  x: number,
  y: number,
  size: number,
  aimX: number,
  aimY: number,
  color: SkyColors,
) {
  const s = size
  const X = (dx: number) => x + dx * s
  const Y = (dy: number) => y - dy * s
  const line = (width: number, ...points: number[]) => {
    ctx.lineWidth = s * width
    ctx.beginPath()
    ctx.moveTo(points[0], points[1])
    for (let index = 2; index < points.length; index += 2) ctx.lineTo(points[index], points[index + 1])
    ctx.stroke()
  }
  const head = (hx: number, hy: number) => {
    ctx.beginPath()
    ctx.arc(hx, hy, s * 0.12, 0, Math.PI * 2)
    ctx.fill()
  }
  setColor(ctx, "fillStyle", color.near, "#04060f")
  setColor(ctx, "strokeStyle", color.near, "#04060f")
  ctx.lineCap = "round"
  ctx.lineJoin = "round"

  // 삼각대: 펴는 중이면 다리가 모여 있고 낮다. 다 폈으면 카메라를 얹어 하늘로 향한다
  const tripodX = X(0.62)
  if (pose === "setup") {
    for (const spread of [-0.05, 0, 0.05]) line(0.09, tripodX, Y(0.45), tripodX + spread * s, y + 1)
  } else {
    const top = Y(0.62)
    for (const spread of [-0.2, 0.02, 0.22]) line(0.09, tripodX, top, tripodX + spread * s, y + 1)
    ctx.save()
    ctx.translate(tripodX, top)
    ctx.rotate(Math.atan2(aimY - top, aimX - tripodX))
    ctx.fillRect(-s * 0.08, -s * 0.09, s * 0.3, s * 0.18)
    ctx.restore()
  }

  if (pose === "setup") {
    // 쪼그려 앉아 삼각대 다리를 편다
    head(X(0.12), Y(0.64))
    line(0.24, X(0.04), Y(0.5), X(0), Y(0.26))
    line(0.1, X(0), Y(0.24), X(0.18), Y(0.16), X(0.12), y + 1)
    line(0.1, X(0), Y(0.24), X(-0.1), Y(0.1), X(-0.16), y + 1)
    line(0.08, X(0.06), Y(0.44), X(0.32), Y(0.4), X(0.58), Y(0.36))
  } else if (pose === "wait") {
    // 캠핑 의자에 기대 앉아 기다린다
    line(0.05, X(-0.22), Y(0.3), X(0.12), Y(0.3))
    line(0.04, X(-0.18), Y(0.3), X(0.1), y + 1)
    line(0.04, X(0.1), Y(0.3), X(-0.18), y + 1)
    line(0.05, X(-0.22), Y(0.3), X(-0.28), Y(0.66))
    line(0.24, X(-0.15), Y(0.38), X(-0.12), Y(0.68))
    head(X(-0.1), Y(0.85))
    line(0.1, X(-0.13), Y(0.36), X(0.13), Y(0.38), X(0.16), y + 1)
    line(0.08, X(-0.12), Y(0.62), X(0.02), Y(0.44))
  } else if (pose === "phone") {
    // 선 채로 고개를 숙이고 휴대폰으로 구름을 본다
    line(0.26, X(0), Y(0.74), X(0), Y(0.36))
    line(0.1, X(0), Y(0.36), X(-0.06), y + 1)
    line(0.1, X(0), Y(0.36), X(0.06), y + 1)
    head(X(0.05), Y(0.87))
    line(0.08, X(0.02), Y(0.66), X(0.1), Y(0.5), X(0.17), Y(0.58))
    const alpha = ctx.globalAlpha
    ctx.globalAlpha = alpha * 0.9
    setColor(ctx, "fillStyle", color.ink2, "#c3c8d8")
    ctx.fillRect(X(0.15), Y(0.66), s * 0.06, s * 0.1)
    ctx.globalAlpha = alpha * 0.18
    ctx.beginPath()
    ctx.arc(X(0.18), Y(0.62), s * 0.18, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = alpha
  } else if (pose === "look") {
    // 일어서서 하늘을 가리킨다
    line(0.26, X(0), Y(0.74), X(0), Y(0.36))
    line(0.1, X(0), Y(0.36), X(-0.07), y + 1)
    line(0.1, X(0), Y(0.36), X(0.07), y + 1)
    head(X(-0.02), Y(0.91))
    const shoulderX = X(0)
    const shoulderY = Y(0.68)
    const reach = Math.hypot(aimX - shoulderX, aimY - shoulderY) || 1
    line(0.08, shoulderX, shoulderY, shoulderX + ((aimX - shoulderX) / reach) * s * 0.48, shoulderY + ((aimY - shoulderY) / reach) * s * 0.48)
    line(0.08, X(0.02), Y(0.64), X(0.12), Y(0.46))
  } else {
    // 삼각대 옆에 서서 기다린다
    head(X(0), Y(0.9))
    ctx.beginPath()
    ctx.roundRect(X(-0.13), Y(0.76), s * 0.26, s * 0.46, s * 0.08)
    ctx.fill()
    line(0.1, X(-0.06), Y(0.34), X(-0.1), y + 1)
    line(0.1, X(0.06), Y(0.34), X(0.1), y + 1)
    line(0.1, X(0.1), Y(0.66), tripodX - s * 0.04, Y(0.6))
  }
}
