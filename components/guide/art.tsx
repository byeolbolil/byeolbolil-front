/**
 * 별 보기 안내 그림의 재료. 밤하늘 한 장(`SkyScene`)을 별의 수, 은하수, 달, 구름, 도시 불빛, 땅 모양을 바꿔 가며 그린다.
 * 같은 `seed`면 별이 같은 자리에 찍혀서, 여러 장을 나란히 두면 "같은 하늘에서 무엇이 달라졌는지"가 보인다.
 *
 * 그림은 설명을 위한 것이고 측정값이 아니다. 별의 수나 밝기는 어떤 자료에도 맞춘 것이 아니라서 숫자를 붙이지 않는다.
 * 별 자리는 고정된 난수로 정해서 서버가 그린 것과 브라우저가 받은 것이 늘 같다. 상태가 없어 서버에서 다 그린다.
 * 색은 모두 토큰(`var(--…)`)을 써서 빨간 야간 모드에서도 함께 바뀐다.
 */
import type { ReactNode } from "react"
import { moonLitPath } from "@/lib/tonight/moon"

/** 고정된 난수. 같은 seed면 같은 수열이 나온다 */
export function rng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

const round = (value: number) => Math.round(value * 10) / 10
const whole = (value: number) => Math.round(value)

/** 별 하나. 자리와, 0~1의 밝기. 대부분의 별은 어둡다 */
export interface Star {
  x: number
  y: number
  b: number
}

export function scatter(seed: number, count: number, width: number, height: number): Star[] {
  const rand = rng(seed)
  return Array.from({ length: count }, () => ({ x: whole(rand() * width), y: whole(rand() * height), b: rand() ** 3 }))
}

/** 별 무리. `limit`가 1이면 다 보이고, 작을수록 밝은 별만 남는다 */
export function Stars({ stars, limit = 1, scale = 1 }: { stars: readonly Star[]; limit?: number; scale?: number }) {
  const floor = 1 - limit
  return (
    <g fill="var(--star)">
      {stars
        .filter((star) => star.b >= floor)
        .flatMap((star, index) => {
          const r = round((0.45 + star.b * 1.5) * scale)
          const dot = <circle key={index} cx={star.x} cy={star.y} r={r} opacity={round(0.35 + star.b * 0.65)} />
          // 밝은 별만 둘레에 옅은 빛을 둔다. 별마다 두면 페이지가 무거워진다
          return star.b > 0.6 ? [<circle key={`${index}g`} cx={star.x} cy={star.y} r={round(r * 2.6)} opacity={0.12} />, dot] : [dot]
        })}
    </g>
  )
}

/** 구름 한 덩이의 자리(그림 너비와 높이에 대한 비율). 앞의 것부터 채워서 구름이 늘어난다 */
const CLOUD_CLUMPS: ReadonlyArray<readonly [number, number, number]> = [
  [0.22, 0.3, 1],
  [0.75, 0.62, 1.1],
  [0.5, 0.15, 0.9],
  [0.3, 0.68, 1.15],
  [0.86, 0.28, 1],
  [0.58, 0.45, 1.2],
  [0.08, 0.5, 1],
  [0.4, 0.38, 1.1],
  [0.95, 0.5, 0.9],
  [0.66, 0.05, 1],
]

function Cloud({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${round(x)} ${round(y)}) scale(${round(size * 10) / 10})`}>
      <ellipse cx={-14} cy={4} rx={16} ry={10} />
      <ellipse cx={2} cy={-4} rx={18} ry={14} />
      <ellipse cx={18} cy={3} rx={15} ry={10} />
      <rect x={-28} y={3} width={58} height={11} rx={5.5} />
    </g>
  )
}

export type Ground = "hills" | "city" | "town" | "mountain" | "none"

function GroundShape({ ground, w, h }: { ground: Ground; w: number; h: number }) {
  if (ground === "none") return null
  if (ground === "city") {
    // 도시의 건물과 불 켜진 창
    const rand = rng(77)
    const blocks: Array<[number, number, number]> = []
    for (let x = 0; x < w; ) {
      const bw = 8 + rand() * 14
      blocks.push([x, bw, h * (0.12 + rand() * 0.16)])
      x += bw + 1
    }
    return (
      <g>
        {blocks.map(([x, bw, bh]) => (
          <rect key={x} x={round(x)} y={round(h - bh)} width={round(bw)} height={round(bh)} fill="var(--shade)" />
        ))}
        <g fill="var(--star)" opacity={0.7}>
          {blocks.flatMap(([x, bw, bh], index) =>
            Array.from({ length: Math.floor(bh / 7) }, (_, row) =>
              (index + row) % 3 === 0 ? null : (
                <rect key={`${x}-${row}`} x={round(x + 2 + ((row * 5) % Math.max(1, bw - 5)))} y={round(h - bh + 3 + row * 7)} width={1.6} height={1.6} />
              ),
            ),
          )}
        </g>
      </g>
    )
  }
  if (ground === "town") {
    // 낮은 언덕 위의 띄엄띄엄한 불빛
    return (
      <g>
        <path d={`M0 ${h * 0.86} Q${w * 0.25} ${h * 0.8} ${w * 0.5} ${h * 0.85} T${w} ${h * 0.83} V${h} H0Z`} fill="var(--shade)" />
        <g fill="var(--star)" opacity={0.75}>
          {[0.08, 0.14, 0.2, 0.31, 0.37, 0.55, 0.72, 0.8].map((x) => (
            <circle key={x} cx={round(x * w)} cy={round(h * (0.88 + (x * 7) % 0.06))} r={0.9} />
          ))}
        </g>
      </g>
    )
  }
  if (ground === "mountain") {
    return (
      <g>
        <path d={`M0 ${h * 0.72} L${w * 0.18} ${h * 0.6} L${w * 0.34} ${h * 0.74} L${w * 0.55} ${h * 0.56} L${w * 0.78} ${h * 0.76} L${w} ${h * 0.66} V${h} H0Z`} fill="var(--night-1)" />
        <path d={`M0 ${h * 0.9} Q${w * 0.3} ${h * 0.78} ${w * 0.55} ${h * 0.88} T${w} ${h * 0.86} V${h} H0Z`} fill="var(--shade)" />
      </g>
    )
  }
  return (
    <g>
      <path d={`M0 ${h * 0.84} Q${w * 0.2} ${h * 0.76} ${w * 0.42} ${h * 0.82} T${w * 0.8} ${h * 0.79} T${w} ${h * 0.8} V${h} H0Z`} fill="var(--night-1)" />
      <path d={`M0 ${h * 0.92} Q${w * 0.35} ${h * 0.85} ${w * 0.6} ${h * 0.9} T${w} ${h * 0.9} V${h} H0Z`} fill="var(--shade)" />
    </g>
  )
}

export interface SkySceneProps {
  /** 그라데이션과 필터 id의 앞머리. 한 페이지 안에서 겹치지 않게 그림 이름과 칸 번호로 만든다 */
  uid: string
  w?: number
  h?: number
  seed?: number
  count?: number
  /** 보이는 별의 한계. 1이면 희미한 별까지, 작을수록 밝은 별만 */
  limit?: number
  /** 은하수의 진하기 0~1 */
  milkyWay?: number
  /** 지평선의 도시 불빛 0~1과 그 가로 자리 0~1 */
  glow?: number
  glowX?: number
  /** 하늘 전체가 밝아진 정도 0~1(달빛이나 도시 불빛) */
  wash?: number
  moon?: { x: number; y: number; r: number; fraction?: number; waxing?: boolean; glow: number }
  /** 구름이 덮은 정도 0~1 */
  clouds?: number
  ground?: Ground
  /** 별이 선으로 늘어난 길이(그림 단위). 셔터를 오래 연 사진 */
  trails?: number
  /** 초점이 나간 정도. 별이 뿌옇게 번진다 */
  defocus?: number
  /** 사진의 거친 점 0~1 */
  noise?: number
  /** 그림 위에 더 그릴 것 */
  children?: ReactNode
  className?: string
}

/** 밤하늘 한 장 */
export function SkyScene({
  uid,
  w = 160,
  h = 120,
  seed = 7,
  count = 120,
  limit = 1,
  milkyWay = 0,
  glow = 0,
  glowX = 0.5,
  wash = 0,
  moon,
  clouds = 0,
  ground = "hills",
  trails = 0,
  defocus = 0,
  noise = 0,
  children,
  className,
}: SkySceneProps) {
  const stars = scatter(seed, count, w, h * 0.9)
  const band = scatter(seed + 1000, Math.round(110 * milkyWay), w, h).map((star) => {
    // 은하수 띠 안으로 옮긴다. 띠는 왼쪽 아래에서 오른쪽 위로 비스듬히 지난다
    const t = star.x / w
    const cx = w * (0.12 + t * 0.62)
    const cy = h * (1 - t)
    const off = (star.y / h - 0.5) * w * 0.16
    return { x: round(cx + off * 0.8), y: round(cy + off * 0.6), b: star.b * 0.6 }
  })
  const cloudCount = Math.round(clouds * CLOUD_CLUMPS.length)
  const sky = `${uid}-sky`
  const blur = `${uid}-blur`
  const haze = `${uid}-glow`
  const moonGlow = `${uid}-moon`
  const soft = `${uid}-soft`
  return (
    <svg className={className} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--night-0)" />
          <stop offset="1" stopColor="var(--night-2)" />
        </linearGradient>
        <filter id={blur} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={round(w * 0.035)} />
        </filter>
        <filter id={soft} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={round(1 + defocus * 2.5)} />
        </filter>
        <radialGradient id={haze} cx={glowX} cy="1.05" r="0.85">
          <stop offset="0" stopColor="var(--warn)" stopOpacity={round(glow * 0.75 * 100) / 100} />
          <stop offset="0.55" stopColor="var(--warn)" stopOpacity={round(glow * 0.22 * 100) / 100} />
          <stop offset="1" stopColor="var(--warn)" stopOpacity={0} />
        </radialGradient>
        {moon ? (
          <radialGradient id={moonGlow}>
            <stop offset="0.2" stopColor="var(--ink)" stopOpacity={round(moon.glow * 0.5 * 100) / 100} />
            <stop offset="1" stopColor="var(--ink)" stopOpacity={0} />
          </radialGradient>
        ) : null}
      </defs>
      <rect width={w} height={h} fill={`url(#${sky})`} />
      {wash > 0 ? <rect width={w} height={h} fill="var(--night-3)" opacity={round(wash * 100) / 100} /> : null}
      {milkyWay > 0 ? (
        <g>
          <path
            d={`M${w * 0.02} ${h * 1.05} L${w * 0.26} ${h * 1.05} L${w * 0.86} ${-h * 0.05} L${w * 0.62} ${-h * 0.05}Z`}
            fill="var(--ink)"
            opacity={round(milkyWay * 0.17 * 100) / 100}
            filter={`url(#${blur})`}
          />
          <ellipse cx={w * 0.3} cy={h * 0.72} rx={w * 0.12} ry={h * 0.12} fill="var(--star)" opacity={round(milkyWay * 0.16 * 100) / 100} filter={`url(#${blur})`} />
          <Stars stars={band} limit={1} scale={0.7} />
        </g>
      ) : null}
      {trails > 0 ? (
        <g stroke="var(--star)" strokeLinecap="round" fill="none">
          {stars
            .filter((star) => star.b >= 1 - limit)
            .map((star, index) => (
              <path
                key={index}
                d={`M${star.x} ${star.y} l${round(trails)} ${round(-trails * 0.35)}`}
                strokeWidth={round(0.5 + star.b * 1.3)}
                opacity={round(0.35 + star.b * 0.6)}
              />
            ))}
        </g>
      ) : defocus > 0 ? (
        <g filter={`url(#${soft})`}>
          <Stars stars={stars} limit={limit} scale={1 + defocus * 1.6} />
        </g>
      ) : (
        <Stars stars={stars} limit={limit} />
      )}
      {glow > 0 ? <rect width={w} height={h} fill={`url(#${haze})`} /> : null}
      {moon ? (
        <g>
          <circle cx={moon.x} cy={moon.y} r={moon.r * (3 + moon.glow * 5)} fill={`url(#${moonGlow})`} />
          <circle cx={moon.x} cy={moon.y} r={moon.r} fill="var(--night-3)" />
          <path d={moonLitPath(moon.x, moon.y, moon.r, moon.fraction ?? 1, moon.waxing ?? true)} fill="var(--ink)" />
        </g>
      ) : null}
      {cloudCount > 0 ? (
        <g fill="color-mix(in srgb, var(--cloud) 62%, var(--night-1))">
          {CLOUD_CLUMPS.slice(0, cloudCount).map(([x, y, size]) => (
            <Cloud key={`${x}-${y}`} x={x * w} y={y * h} size={(size * w) / 160} />
          ))}
        </g>
      ) : null}
      {noise > 0 ? (
        <g fill="var(--ink-3)">
          {scatter(seed + 2000, Math.round(noise * 140), w, h).map((dot, index) => (
            <rect key={index} x={dot.x} y={dot.y} width={0.8} height={0.8} opacity={round(0.15 + dot.b * 0.5)} />
          ))}
        </g>
      ) : null}
      <GroundShape ground={ground} w={w} h={h} />
      {children}
    </svg>
  )
}

/** 휴대폰 겉모양. 안쪽 화면 자리는 x 6~54, y 10~110(60×120 기준)이다 */
export function PhoneFrame({ children, x = 0, y = 0, uid }: { children?: ReactNode; x?: number; y?: number; uid: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <defs>
        <clipPath id={`${uid}-screen`}>
          <rect x={5} y={6} width={50} height={108} rx={5} />
        </clipPath>
      </defs>
      <rect x={1} y={1} width={58} height={118} rx={9} fill="var(--night-1)" stroke="var(--ink-3)" strokeWidth={1.5} />
      <g clipPath={`url(#${uid}-screen)`}>
        <rect x={5} y={6} width={50} height={108} fill="var(--night-0)" />
        {children}
      </g>
    </g>
  )
}

/** 짚어 주는 금색 고리 */
export function Ring({ x, y, r }: { x: number; y: number; r: number }) {
  return <circle cx={x} cy={y} r={r} fill="none" stroke="var(--star)" strokeWidth={1.8} />
}
