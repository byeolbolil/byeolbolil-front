/**
 * 별 보기 안내의 그림들. 글은 `lib/guides/content.ts`에 있고, 그림은 이름(`GuideFigureId`)으로 고른다.
 * 그림마다 낯선 말 하나가 무엇인지를 보여 주는 것이 목적이다. 이름표는 SVG 글자 대신 HTML로 달아서 좁은 화면에서도 읽히게 한다.
 * 모두 서버에서 그리고 브라우저 스크립트는 쓰지 않는다. 숫자는 글에 이미 있는(출처가 있는) 값만 이름표에 쓴다.
 */
import type { ReactNode } from "react"
import { Rating } from "@/components/tonight/rating"
import { StarIcon } from "@/components/tonight/icons"
import { GUIDE_CHECKS, MCP_URL, guidePath, type GuideFigure, type GuideFigureId } from "@/lib/guides/content"
import { CLEAR_MAX, CLEAR_RUN_HOURS, GRADE_NIGHTS } from "@/lib/guides/example-nights"
import { GUIDE_PHOTOS, isGuidePhoto, type GuidePhotoId } from "@/lib/guides/photos"
import { moonLitPath } from "@/lib/tonight/moon"
import type { RecommendationLevel } from "@/lib/tonight/types"
import { ART, MatArt, TorchArt } from "./tip-art"
import { PhoneFrame, Ring, SkyScene, scatter, Stars, type SkySceneProps } from "./art"

/** 그림 한 칸과 그 아래 이름표 두 줄 */
function Panel({ children, label, sub }: { children: ReactNode; label: string; sub?: string }) {
  return (
    <div className="gd-panel">
      {children}
      <span className="gd-label">
        <b>{label}</b>
        {sub ? <span>{sub}</span> : null}
      </span>
    </div>
  )
}

/** 나란히 놓는 밤하늘 한 장과 이름표 */
type SceneItem = Omit<SkySceneProps, "uid"> & { label: string; sub?: string }

function Scenes({ id, items, columns }: { id: string; items: readonly SceneItem[]; columns?: number }) {
  return (
    <div className="gd-panels" data-columns={columns ?? items.length}>
      {items.map(({ label, sub, ...scene }, index) => (
        <Panel key={label} label={label} sub={sub}>
          <SkyScene {...scene} uid={`${id}-${index}`} className="gd-sky" />
        </Panel>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// 구름

function CloudAmounts() {
  return (
    <Scenes
      id="cloud-amounts"
      items={[
        { label: "구름 거의 없음", sub: "20% 미만, 맑은 시간", clouds: 0.1, seed: 11 },
        { label: "구름 조금", sub: "30% 이하, 맑은 시간", clouds: 0.3, seed: 11 },
        { label: "구름 많음", sub: "30% 넘게, 맑지 않은 시간", clouds: 0.9, seed: 11 },
      ]}
    />
  )
}

function ClearRun() {
  const RUN = CLEAR_RUN_HOURS
  const w = 340
  const cell = 28
  const left = 58
  const chartTop = 14
  const chartH = 90
  const y = (cover: number) => chartTop + chartH * (1 - cover / 100)
  const line = y(30)
  const bandTop = chartTop + chartH + 14
  const clear = RUN.map((cover) => cover <= CLEAR_MAX)
  const first = clear.indexOf(true)
  const last = clear.lastIndexOf(true)
  return (
    <svg className="gd-wide" viewBox={`0 0 ${w} 184`} aria-hidden="true">
      {RUN.map((cover, index) => (
        <rect
          key={index}
          x={left + index * cell + 5}
          y={y(cover)}
          width={cell - 10}
          height={chartTop + chartH - y(cover)}
          rx={3}
          fill="var(--cloud)"
          opacity={clear[index] ? 0.35 : 0.7}
        />
      ))}
      <line x1={left} x2={left + RUN.length * cell} y1={line} y2={line} stroke="var(--star)" strokeWidth={1.5} strokeDasharray="5 4" />
      <text x={0} y={line + 4} fontSize={13} fill="var(--star)">
        구름 30%
      </text>
      <rect x={left} y={bandTop} width={RUN.length * cell} height={40} rx={10} fill="var(--night-2)" />
      {RUN.map((cover, index) => {
        const cx = left + index * cell + cell / 2
        const cy = bandTop + 20
        return clear[index] ? (
          <g key={index} fill="var(--star)">
            <circle cx={cx - 5} cy={cy - 5} r={1.8} />
            <circle cx={cx + 6} cy={cy - 1} r={1.3} />
            <circle cx={cx - 1} cy={cy + 7} r={1.5} />
          </g>
        ) : (
          <g key={index} transform={`translate(${cx} ${cy + 2}) scale(${(0.5 + cover / 200).toFixed(2)})`} fill="var(--cloud)" opacity={0.75}>
            <circle cx={-6} cy={2} r={5} />
            <circle cx={1} cy={-3} r={7} />
            <circle cx={8} cy={2} r={5} />
            <rect x={-11} y={2} width={24} height={6} rx={3} />
          </g>
        )
      })}
      <rect
        x={left + first * cell + 1.5}
        y={bandTop + 1.5}
        width={(last - first + 1) * cell - 3}
        height={37}
        rx={9}
        fill="none"
        stroke="var(--star)"
        strokeWidth={2}
      />
      <text x={left + ((first + last + 1) / 2) * cell} y={bandTop + 58} textAnchor="middle" fontSize={13} fill="var(--ink)">
        맑은 시간
      </text>
    </svg>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// 달

/** 한 달 동안의 달. 빛나는 면의 비율과, 그 밤 하늘이 얼마나 밝아지는지(그림의 값) */
const MONTH: ReadonlyArray<{ fraction: number; waxing: boolean; light: number; label?: string }> = [
  { fraction: 0.02, waxing: true, light: 0, label: "그믐 무렵" },
  { fraction: 0.22, waxing: true, light: 0.08 },
  { fraction: 0.5, waxing: true, light: 0.25, label: "반달" },
  { fraction: 0.8, waxing: true, light: 0.6 },
  { fraction: 1, waxing: true, light: 1, label: "보름" },
  { fraction: 0.8, waxing: false, light: 0.6 },
  { fraction: 0.5, waxing: false, light: 0.25, label: "반달" },
  { fraction: 0.22, waxing: false, light: 0.08 },
]

function MoonMonth() {
  const w = 400
  const h = 150
  const col = w / MONTH.length
  const stars = scatter(31, 220, w, 96)
  return (
    <div className="gd-month">
      <svg className="gd-wide" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        <defs>
          <linearGradient id="moon-month-wash" x1="0" x2="1">
            {MONTH.map((day, index) => (
              <stop key={index} offset={((index + 0.5) / MONTH.length).toFixed(3)} stopColor="var(--cloud)" stopOpacity={(day.light * 0.4).toFixed(2)} />
            ))}
          </linearGradient>
        </defs>
        <rect width={w} height={104} rx={12} fill="var(--night-0)" />
        <rect width={w} height={104} rx={12} fill="url(#moon-month-wash)" />
        {MONTH.map((day, index) => (
          <g key={index}>
            <Stars stars={stars.filter((star) => star.x >= index * col && star.x < (index + 1) * col)} limit={1 - day.light * 0.93} />
          </g>
        ))}
        {MONTH.map((day, index) => {
          const cx = index * col + col / 2
          return (
            <g key={index}>
              {day.light > 0.5 ? <circle cx={cx} cy={128} r={18} fill="var(--ink)" opacity={0.1 * day.light} /> : null}
              <circle cx={cx} cy={128} r={12} fill="var(--night-3)" />
              <path d={moonLitPath(cx, 128, 12, day.fraction, day.waxing)} fill="var(--ink)" />
            </g>
          )
        })}
      </svg>
      <div className="gd-month-labels" aria-hidden="true">
        {MONTH.map((day, index) => (
          <span key={index}>{day.label ?? ""}</span>
        ))}
      </div>
    </div>
  )
}

function MoonDisc({ fraction, glow }: { fraction: number; glow: number }) {
  return (
    <svg className="gd-sky" viewBox="0 0 160 120" aria-hidden="true">
      <defs>
        <radialGradient id={`half-moon-${fraction}`}>
          <stop offset="0.25" stopColor="var(--ink)" stopOpacity={0.55 * glow} />
          <stop offset="1" stopColor="var(--ink)" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect width={160} height={120} fill="var(--night-0)" />
      <circle cx={80} cy={60} r={16 + glow * 44} fill={`url(#half-moon-${fraction})`} />
      <circle cx={80} cy={60} r={16} fill="var(--night-3)" />
      <path d={moonLitPath(80, 60, 16, fraction, true)} fill="var(--ink)" />
    </svg>
  )
}

function HalfMoon() {
  return (
    <div className="gd-panels" data-columns={2}>
      <Panel label="반달" sub="보름달의 약 9%만큼 밝아요">
        <MoonDisc fraction={0.5} glow={0.18} />
      </Panel>
      <Panel label="보름달" sub="하늘 전체가 환해져요">
        <MoonDisc fraction={1} glow={1} />
      </Panel>
    </div>
  )
}

function MoonPair() {
  return (
    <Scenes
      id="moon-pair"
      items={[
        { label: "밝은 달이 뜬 밤", sub: "밝은 별만 보여요", seed: 23, count: 150, limit: 0.12, wash: 0.55, moon: { x: 118, y: 30, r: 9, glow: 1 } },
        { label: "달 없는 밤", sub: "희미한 별까지 보여요", seed: 23, count: 150, milkyWay: 0.8 },
      ]}
    />
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// 하늘 밝기

function Horizons() {
  return (
    <Scenes
      id="horizons"
      items={[
        { label: "도시", sub: "밝은 별만", seed: 41, count: 150, limit: 0.08, glow: 1, wash: 0.5, ground: "city" },
        { label: "도시 근교", sub: "별자리까지", seed: 41, count: 150, limit: 0.35, glow: 0.6, glowX: 0.15, wash: 0.2, ground: "town" },
        { label: "산속", sub: "은하수까지", seed: 41, count: 150, milkyWay: 0.9, glow: 0.25, glowX: 0.9, ground: "mountain" },
      ]}
    />
  )
}

const SKY_CLASS_SCENES: readonly SceneItem[] = [
  { label: "은하수가 또렷한 하늘", milkyWay: 1, count: 160 },
  { label: "은하수가 잘 보이는 하늘", milkyWay: 0.75, count: 160, limit: 0.7, glow: 0.25, glowX: 0.1 },
  { label: "은하수가 보이는 하늘", milkyWay: 0.4, count: 160, limit: 0.4, glow: 0.5, wash: 0.15 },
  { label: "은하수가 안 보이는 하늘", count: 160, limit: 0.2, glow: 0.75, wash: 0.3, ground: "town" },
  { label: "밝은 별만 보이는 하늘", count: 160, limit: 0.06, glow: 1, wash: 0.5, ground: "city" },
]

function SkyClasses() {
  return <Scenes id="sky-classes" columns={5} items={SKY_CLASS_SCENES.map((scene) => ({ ...scene, seed: 53 }))} />
}

// ---------------------------------------------------------------------------------------------------------------------
// 어두워지는 시간

function Twilight() {
  const w = 480
  const horizon = 132
  const stars = scatter(61, 260, w, horizon - 8)
  // 해의 깊이는 각도에 비례해서 그린다(12°와 18°). 그림 단위 4가 1°다
  const suns = [
    { x: 60, depth: 0 },
    { x: 240, depth: 12 * 4 },
    { x: 410, depth: 18 * 4 },
  ]
  return (
    <div className="gd-twilight">
      <svg className="gd-wide" viewBox={`0 0 ${w} 220`} aria-hidden="true">
        <defs>
          <linearGradient id="twilight-sky" x1="0" x2="1">
            <stop offset="0" stopColor="var(--dusk)" />
            <stop offset="0.38" stopColor="var(--night-2)" />
            <stop offset="0.75" stopColor="var(--night-0)" />
          </linearGradient>
          <linearGradient id="twilight-glow" x1="0" x2="1">
            <stop offset="0" stopColor="var(--warn)" stopOpacity={0.55} />
            <stop offset="0.45" stopColor="var(--warn)" stopOpacity={0.08} />
            <stop offset="0.7" stopColor="var(--warn)" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="twilight-fade" x1="0" x2="0" y1="1" y2="0">
            <stop offset="0" stopColor="var(--warn)" stopOpacity={1} />
            <stop offset="0.35" stopColor="var(--warn)" stopOpacity={0} />
          </linearGradient>
          <mask id="twilight-mask">
            <rect width={w} height={horizon} fill="url(#twilight-fade)" />
          </mask>
          <filter id="twilight-blur" x="-20%" y="-50%" width="140%" height="200%">
            <feGaussianBlur stdDeviation={14} />
          </filter>
        </defs>
        <rect width={w} height={horizon} rx={12} fill="url(#twilight-sky)" />
        <rect width={w} height={horizon} fill="url(#twilight-glow)" mask="url(#twilight-mask)" />
        <Stars stars={stars.filter((star) => star.x > 170 && star.x <= 330)} limit={0.12} />
        <Stars stars={stars.filter((star) => star.x > 330)} limit={1} />
        <path d={`M335 ${horizon} L372 0 L428 0 L395 ${horizon}Z`} fill="var(--ink)" opacity={0.12} filter="url(#twilight-blur)" />
        {/* 지평선 아래를 잘라 보여 주는 단면 */}
        <rect y={horizon} width={w} height={220 - horizon} fill="var(--night-1)" />
        <line x1={0} x2={w} y1={horizon} y2={horizon} stroke="var(--ink-3)" strokeWidth={1.5} />
        {suns.map((sun, index) => (
          <g key={sun.x}>
            {sun.depth > 0 ? (
              <>
                <line x1={sun.x} x2={sun.x} y1={horizon} y2={horizon + sun.depth} stroke="var(--ink-3)" strokeDasharray="3 3" />
                <text x={sun.x + 16} y={horizon + sun.depth / 2 + 7} fontSize={20} fill="var(--ink-2)">
                  {index === 1 ? "12°" : "18°"}
                </text>
              </>
            ) : null}
            <circle cx={sun.x} cy={horizon + sun.depth} r={10} fill="var(--warn)" opacity={sun.depth > 0 ? 0.55 : 0.95} />
          </g>
        ))}
      </svg>
      <div className="gd-panels gd-steps3" data-columns={3}>
        <span className="gd-label">
          <b>해 진 직후</b>
          <span>하늘이 아직 밝아요</span>
        </span>
        <span className="gd-label">
          <b>지평선 아래 12°</b>
          <span>밝은 별과 별자리</span>
        </span>
        <span className="gd-label">
          <b>지평선 아래 18°</b>
          <span>은하수까지</span>
        </span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// 챙길 것

function ThermosArt() {
  return (
    <svg {...ART}>
      <rect x={20} y={12} width={16} height={31} rx={4} />
      <path d="M22 12V8h12v4" />
      <path d="M20 22h16" />
      <g className="lit">
        <path d="M42 18c2 2 2 4 0 6s-2 4 0 6" />
      </g>
    </svg>
  )
}

function SheetArt() {
  return (
    <svg {...ART}>
      <path d="M8 36l10-12h30l-10 12Z" />
      <path d="M14 30h30" strokeDasharray="3 3" />
      <g className="lit">
        <path d="M18 9c-2 3-3 5-3 6.500a3 3 0 0 0 6 0c0-1.500-1-3.500-3-6.500Z" />
        <path d="M36 12c-1.500 2.200-2.200 3.700-2.200 4.800a2.200 2.200 0 0 0 4.400 0c0-1.100-.7-2.600-2.200-4.800Z" />
      </g>
    </svg>
  )
}

function ClothArt() {
  return (
    <svg {...ART}>
      <circle cx={22} cy={26} r={12} />
      <circle cx={22} cy={26} r={6} />
      <path d="M34 34l12-6 4 10-12 6Z" />
      <g className="lit">
        <path d="M42 8l1 2.500 2.500 1-2.500 1-1 2.500-1-2.500-2.500-1 2.500-1Z" />
      </g>
    </svg>
  )
}

function JacketArt() {
  return (
    <svg {...ART}>
      <path d="M22 6l6 5 6-5 10 5 4 12-6 2v18H14V25l-6-2 4-12Z" />
      <path d="M28 11v32" />
      <path d="M20 30h5M31 30h5" />
    </svg>
  )
}

const PACKING: ReadonlyArray<{ label: string; art: ReactNode }> = [
  { label: "겉옷 한 겹 더", art: <JacketArt /> },
  { label: "돗자리나 캠핑 의자", art: <MatArt /> },
  { label: "빨간 셀로판 붙인 손전등", art: <TorchArt /> },
  { label: "따뜻한 마실 것", art: <ThermosArt /> },
  { label: "깔개 밑에 깔 비닐", art: <SheetArt /> },
  { label: "렌즈 닦을 천", art: <ClothArt /> },
]

function Packing() {
  return (
    <ul className="gd-pack">
      {PACKING.map((item) => (
        <li key={item.label}>
          <span className="gd-art">{item.art}</span>
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  )
}

function Dew() {
  const drops = scatter(71, 26, 150, 60)
  return (
    <div className="gd-dew">
      <svg className="gd-wide" viewBox="0 0 340 130" aria-hidden="true">
        <rect width={340} height={130} rx={12} fill="var(--night-1)" />
        {/* 돗자리 */}
        <path d="M20 108l36-48h120l-36 48Z" fill="var(--night-3)" />
        <path d="M60 108l36-48M100 108l36-48" stroke="var(--night-2)" strokeWidth={4} />
        <g fill="var(--sky-clear)">
          {drops.map((drop, index) => (
            <circle key={index} cx={38 + drop.x * 0.9 + (60 - drop.y) * 0.55} cy={64 + drop.y * 0.72} r={1 + drop.b * 2.2} opacity={0.75} />
          ))}
        </g>
        {/* 렌즈 */}
        <circle cx={262} cy={66} r={42} fill="var(--night-3)" />
        <circle cx={262} cy={66} r={28} fill="var(--night-0)" />
        <circle cx={262} cy={66} r={42} fill="none" stroke="var(--ink-3)" strokeWidth={2} />
        <g fill="var(--sky-clear)">
          {drops.slice(0, 16).map((drop, index) => (
            <circle key={index} cx={240 + (drop.x % 46)} cy={46 + (drop.y % 40)} r={1 + drop.b * 1.8} opacity={0.8} />
          ))}
        </g>
      </svg>
      <span className="gd-chip">이슬 주의</span>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// 눈과 불빛

function DarkAdapt() {
  return (
    <Scenes
      id="dark-adapt"
      items={[
        { label: "도착했을 때", sub: "밝은 별 몇 개", seed: 83, count: 170, limit: 0.08 },
        { label: "5~8분 뒤", sub: "별이 늘어요", seed: 83, count: 170, limit: 0.4 },
        { label: "40분 뒤", sub: "희미한 별과 은하수", seed: 83, count: 170, limit: 1, milkyWay: 0.8 },
      ]}
    />
  )
}

/** 손전등을 든 사람의 옆모습. 손은 (x+12, y-28) 언저리에 있다 */
function Person({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} fill="var(--shade)" stroke="var(--ink-3)" strokeWidth={1}>
      <circle cx={0} cy={-52} r={6} />
      <path d="M-6 -44h12l2 22h-4l-1 22h-3l-1-18-1 18h-3l-1-22h-4Z" />
      <path d="M5 -40l9 10" strokeWidth={3} stroke="var(--shade)" />
    </g>
  )
}

function RedLight() {
  return (
    <div className="gd-panels" data-columns={2}>
      <Panel label="흰 불빛" sub="눈이 부시고 별이 묻혀요">
        <SkyScene uid="red-light-0" className="gd-sky" seed={91} count={150} limit={0.1} wash={0.35} ground="none">
          <rect y={104} width={160} height={16} fill="var(--shade)" />
          <path d="M62 78L160 50V112L62 82Z" fill="var(--ink)" opacity={0.28} />
          <path d="M62 78L160 64V100L62 82Z" fill="var(--ink)" opacity={0.3} />
          <Person x={52} y={106} />
        </SkyScene>
      </Panel>
      <Panel label="빨간 불빛을 발밑으로" sub="별이 그대로 보여요">
        <SkyScene uid="red-light-1" className="gd-sky" seed={91} count={150} ground="none" milkyWay={0.6}>
          <rect y={104} width={160} height={16} fill="var(--shade)" />
          <path d="M63 79L58 106H84Z" fill="var(--lamp-red)" opacity={0.45} />
          <ellipse cx={71} cy={106} rx={14} ry={2.5} fill="var(--lamp-red)" opacity={0.5} />
          <Person x={52} y={106} />
        </SkyScene>
      </Panel>
    </div>
  )
}

/** 앱 화면을 단순하게 옮긴 것. 위의 하늘 사진, 등급 한 줄, 글 몇 줄 */
function AppScreen({ red }: { red: boolean }) {
  const ink = red ? "var(--lamp-red)" : "var(--ink)"
  const ink2 = red ? "var(--lamp-red)" : "var(--ink-3)"
  const accent = red ? "var(--lamp-red)" : "var(--star)"
  const sky = red ? "var(--lamp-red)" : "var(--sky-clear)"
  return (
    <g opacity={red ? 0.7 : 1}>
      <rect x={5} y={6} width={50} height={108} fill={red ? "var(--shade)" : "var(--night-1)"} />
      <rect x={8} y={14} width={44} height={30} rx={3} fill={sky} opacity={red ? 0.35 : 0.45} />
      <circle cx={42} cy={22} r={2.5} fill={accent} />
      <rect x={8} y={50} width={24} height={4} rx={2} fill={accent} />
      <rect x={8} y={60} width={40} height={3} rx={1.5} fill={ink} />
      <rect x={8} y={67} width={34} height={3} rx={1.5} fill={ink2} />
      <rect x={8} y={74} width={38} height={3} rx={1.5} fill={ink2} />
      <rect x={8} y={88} width={44} height={14} rx={4} fill={accent} opacity={red ? 0.6 : 0.9} />
    </g>
  )
}

function RedScreen() {
  return (
    <div className="gd-panels" data-columns={2}>
      <Panel label="보통 화면">
        <svg className="gd-phone" viewBox="0 0 60 120" aria-hidden="true">
          <PhoneFrame uid="red-screen-0">
            <AppScreen red={false} />
          </PhoneFrame>
        </svg>
      </Panel>
      <Panel label="적색 화면">
        <svg className="gd-phone" viewBox="0 0 60 120" aria-hidden="true">
          <PhoneFrame uid="red-screen-1">
            <AppScreen red />
          </PhoneFrame>
        </svg>
      </Panel>
    </div>
  )
}

function Parking() {
  return (
    <>
      <SkyScene uid="parking" className="gd-wide" w={480} h={220} seed={97} count={300} milkyWay={0.7} ground="none">
      <path d="M0 176 Q120 160 240 170 T480 166 V220 H0Z" fill="var(--night-1)" />
      <rect y={188} width={480} height={32} fill="var(--shade)" />
      {/* 차. 전조등은 끄고 앞뒤의 작은 등(미등)만 켰다 */}
      <g transform="translate(40 150)">
        <path d="M0 40V28l14-4 12-16h46l20 16 16 4v12Z" fill="var(--night-3)" stroke="var(--ink-3)" />
        <path d="M30 22l9-11h18v11ZM62 22V11h8l13 11Z" fill="var(--night-1)" />
        <circle cx={26} cy={40} r={9} fill="var(--shade)" stroke="var(--ink-3)" />
        <circle cx={90} cy={40} r={9} fill="var(--shade)" stroke="var(--ink-3)" />
        <circle cx={105} cy={30} r={2.6} fill="var(--warn)" />
        <circle cx={105} cy={30} r={7} fill="var(--warn)" opacity={0.18} />
        <circle cx={2.5} cy={30} r={2.6} fill="var(--lamp-red)" />
        <circle cx={2.5} cy={30} r={7} fill="var(--lamp-red)" opacity={0.2} />
      </g>
      {/* 빨간 손전등으로 발밑만 비추며 걷는 사람 */}
      <path d="M246 172L240 190H266Z" fill="var(--lamp-red)" opacity={0.45} />
      <Person x={234} y={190} />
      {/* 돗자리에 누워 하늘을 보는 사람과 삼각대 */}
      <path d="M330 190l10-8h96l-10 8Z" fill="var(--night-3)" />
      <g fill="var(--shade)" stroke="var(--ink-3)">
        <circle cx={352} cy={180} r={5} />
        <path d="M357 177h48l3 6h-51Z" />
      </g>
      <g stroke="var(--ink-3)" strokeWidth={1.5}>
        <path d="M446 150v12M446 162l-8 26M446 162l8 26M446 162v26" />
        <rect x={439} y={142} width={14} height={9} rx={2} fill="var(--night-3)" />
      </g>
    </SkyScene>
      <div className="gd-panels" data-columns={3}>
        <span className="gd-label">
          <b>미등만 켠 차</b>
          <span>전조등은 꺼요</span>
        </span>
        <span className="gd-label">
          <b>빨간 불빛은 발밑으로</b>
          <span>사람 쪽으로 들지 않아요</span>
        </span>
        <span className="gd-label">
          <b>누워서 보는 사람</b>
          <span>삼각대와 카메라</span>
        </span>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// 등급과 예보

function MiniBand({ hours, best, uid }: { hours: readonly number[]; best?: readonly [number, number]; uid: string }) {
  const cell = 26
  const w = hours.length * cell
  return (
    <svg className="gd-band" viewBox={`0 0 ${w} 40`} aria-hidden="true">
      <defs>
        <linearGradient id={uid} x1="0" x2="1">
          <stop offset="0" stopColor="var(--dusk)" />
          <stop offset="0.12" stopColor="var(--night-2)" />
          <stop offset="0.88" stopColor="var(--night-2)" />
          <stop offset="1" stopColor="var(--dusk)" />
        </linearGradient>
      </defs>
      <rect width={w} height={40} rx={10} fill={`url(#${uid})`} />
      {hours.map((value, index) => {
        const cx = index * cell + cell / 2
        if (value <= CLEAR_MAX) {
          return (
            <g key={index} fill="var(--star)">
              <circle cx={cx - 4} cy={15} r={1.7} />
              <circle cx={cx + 5} cy={19} r={1.2} />
              <circle cx={cx - 1} cy={27} r={1.4} />
            </g>
          )
        }
        return (
          <g key={index} transform={`translate(${cx} 22) scale(${(0.4 + value / 220).toFixed(2)})`} fill="var(--cloud)" opacity={(0.1 + value / 125).toFixed(2)}>
            <circle cx={-6} cy={2} r={5} />
            <circle cx={1} cy={-3} r={7} />
            <circle cx={8} cy={2} r={5} />
            <rect x={-11} y={2} width={24} height={6} rx={3} />
          </g>
        )
      })}
      {best ? (
        <rect x={best[0] * cell + 1.5} y={1.5} width={(best[1] - best[0] + 1) * cell - 3} height={37} rx={9} fill="none" stroke="var(--star)" strokeWidth={2} />
      ) : null}
    </svg>
  )
}

function GradeNights() {
  return (
    <ul className="gd-grades">
      {GRADE_NIGHTS.map((night) => (
        <li key={night.level}>
          <Rating level={night.level} />
          <MiniBand hours={night.hours} best={night.best} uid={`grade-${night.level}`} />
        </li>
      ))}
    </ul>
  )
}

const WEEK = ["오늘", "내일", "모레", "사흘 뒤", "나흘 뒤", "닷새 뒤", "엿새 뒤"] as const

function ForecastWeek() {
  return (
    <div className="gd-week">
      <ol className="gd-week-days">
        {WEEK.map((day, index) => (
          <li key={day} data-far={index >= 4 ? "" : undefined} data-note={index === 2 || index === 3 ? "" : undefined}>
            <span>{day}</span>
            <span className="gd-week-mark" style={{ opacity: index >= 4 ? 0.85 - index * 0.12 : 1 }}>
              <StarIcon filled />
              <StarIcon filled />
            </span>
          </li>
        ))}
      </ol>
      <div className="gd-week-notes" aria-hidden="true">
        <span />
        <span className="gd-week-note">예보는 바뀔 수 있어요</span>
        <span className="gd-week-note">먼 날은 흐리게</span>
      </div>
    </div>
  )
}

function MilkyWayHeight() {
  const scene = (uid: string, coreY: number) => (
    <SkyScene uid={uid} className="gd-sky" seed={101} count={150} ground="none">
      <defs>
        <filter id={`${uid}-mw`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={6} />
        </filter>
      </defs>
      <path d={`M30 ${coreY + 30} L60 ${coreY + 30} L140 -10 L110 -10Z`} fill="var(--ink)" opacity={0.16} filter={`url(#${uid}-mw)`} />
      <ellipse cx={52} cy={coreY} rx={16} ry={11} fill="var(--star)" opacity={0.4} filter={`url(#${uid}-mw)`} />
      <ellipse cx={52} cy={coreY} rx={7} ry={5} fill="var(--star)" opacity={0.35} />
      <line x1={0} x2={160} y1={92} y2={92} stroke="var(--star)" strokeDasharray="4 4" strokeWidth={1.2} />
      <text x={154} y={87} textAnchor="end" fontSize={12} fill="var(--star)">
        10°
      </text>
      <rect y={104} width={160} height={16} fill="var(--shade)" />
    </SkyScene>
  )
  return (
    <div className="gd-panels" data-columns={2}>
      <Panel label="중심이 아직 낮을 때" sub="지평선 근처라 흐려요">
        {scene("mw-low", 99)}
      </Panel>
      <Panel label="은하수 보여요" sub="중심이 10°보다 높이 떴어요">
        {scene("mw-high", 64)}
      </Panel>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// 별 사진

function Tripod({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="var(--ink-3)" strokeWidth={2} strokeLinecap="round" fill="none">
      <path d="M0 0v10M0 10l-14 34M0 10l14 34M0 10v34" />
    </g>
  )
}

function PhotoGear() {
  return (
    <div className="gd-panels" data-columns={4}>
      <Panel label="삼각대">
        <svg className="gd-icon" viewBox="0 0 100 100" aria-hidden="true">
          <rect x={36} y={12} width={28} height={46} rx={5} fill="var(--night-3)" stroke="var(--ink-2)" strokeWidth={2} />
          <circle cx={50} cy={22} r={4} fill="var(--night-0)" stroke="var(--ink-3)" />
          <Tripod x={50} y={58} />
          <path d="M44 58h12" stroke="var(--ink-2)" strokeWidth={3} />
        </svg>
      </Panel>
      <Panel label="없으면 바닥에">
        <svg className="gd-icon" viewBox="0 0 100 100" aria-hidden="true">
          <path d="M10 88h80" stroke="var(--ink-3)" strokeWidth={2} />
          <path d="M28 88c0-10 8-16 18-16s14 8 14 16Z" fill="var(--night-3)" />
          <rect x={52} y={36} width={22} height={40} rx={4} transform="rotate(-18 63 56)" fill="var(--night-3)" stroke="var(--ink-2)" strokeWidth={2} />
        </svg>
      </Panel>
      <Panel label="타이머">
        <svg className="gd-icon" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx={50} cy={56} r={28} fill="none" stroke="var(--ink-2)" strokeWidth={2.5} />
          <path d="M50 56V38" stroke="var(--star)" strokeWidth={3} strokeLinecap="round" />
          <path d="M50 56l12 8" stroke="var(--ink-2)" strokeWidth={2.5} strokeLinecap="round" />
          <path d="M44 20h12M50 20v8" stroke="var(--ink-2)" strokeWidth={2.5} strokeLinecap="round" />
          <path d="M50 28a28 28 0 0 1 24 14" stroke="var(--star)" strokeWidth={4} fill="none" strokeLinecap="round" />
        </svg>
      </Panel>
      <Panel label="렌즈는 안 가리게">
        <svg className="gd-icon" viewBox="0 0 100 100" aria-hidden="true">
          {/* 케이스를 끼운 뒷면. 렌즈 둘레가 넉넉히 뚫려 있고 앞이 트여 있다 */}
          <rect x={22} y={14} width={42} height={74} rx={9} fill="var(--ink-3)" opacity={0.35} />
          <rect x={22} y={14} width={42} height={74} rx={9} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
          <rect x={29} y={21} width={22} height={22} rx={7} fill="var(--night-3)" stroke="var(--ink-2)" strokeWidth={1.5} />
          <circle cx={40} cy={32} r={6} fill="var(--night-0)" stroke="var(--star)" strokeWidth={2} />
          <path d="M56 28l24-12M57 33h27M56 38l24 12" stroke="var(--star)" strokeWidth={2} strokeLinecap="round" fill="none" />
        </svg>
      </Panel>
    </div>
  )
}

/** 카메라 앱 화면의 바탕. 어두운 밤 풍경과 아래쪽 셔터 단추 */
function Viewfinder({ uid }: { uid: string }) {
  const stars = scatter(uid.length * 13, 26, 50, 60)
  return (
    <g>
      <rect x={5} y={20} width={50} height={64} fill="var(--night-1)" />
      <g transform="translate(5 20)">
        <Stars stars={stars} limit={0.6} scale={0.6} />
      </g>
      <path d="M5 76q12-6 24-2t26-2v12H5Z" fill="var(--shade)" />
      <circle cx={30} cy={100} r={7} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} />
      <circle cx={30} cy={100} r={5} fill="var(--ink-2)" />
    </g>
  )
}

function Screens({ id, items }: { id: string; items: ReadonlyArray<{ label: string; screen: ReactNode }> }) {
  return (
    <div className="gd-panels gd-screens" data-columns={items.length}>
      {items.map((item, index) => (
        <div key={item.label} className="gd-panel">
          <svg className="gd-phone" viewBox="0 0 60 120" aria-hidden="true">
            <PhoneFrame uid={`${id}-${index}`}>{item.screen}</PhoneFrame>
          </svg>
          <span className="gd-label">
            <span className="gd-step">{["첫째", "둘째", "셋째"][index]}</span>
            <b>{item.label}</b>
          </span>
        </div>
      ))}
    </div>
  )
}

function OnTripod({ uid }: { uid: string }) {
  return (
    <g>
      <Viewfinder uid={uid} />
      <circle cx={30} cy={100} r={9} fill="none" stroke="var(--star)" strokeWidth={2} strokeDasharray="40 20" />
    </g>
  )
}

/** 갤럭시의 세 기능이 만드는 것. 별 점, 별 아래의 사람, 별이 그리는 원 */
function GalaxyModes() {
  return (
    <div className="gd-panels" data-columns={3}>
      <Panel label="천체 사진" sub="별이 가득한 사진">
        <SkyScene uid="galaxy-modes-0" className="gd-sky" seed={151} count={190} milkyWay={0.8} ground="hills" />
      </Panel>
      <Panel label="천체 인물 사진" sub="사람과 별을 함께">
        <SkyScene uid="galaxy-modes-1" className="gd-sky" seed={151} count={150} ground="hills">
          <Standing x={80} y={112} lit />
        </SkyScene>
      </Panel>
      <Panel label="별 궤적" sub="별이 도는 영상">
        <SkyScene uid="galaxy-modes-2" className="gd-sky" count={0} ground="hills">
          <StarArcs cx={96} cy={62} sweep={38} />
        </SkyScene>
      </Panel>
    </div>
  )
}

/** 서 있는 사람. `lit`이면 플래시를 받아 밝고, 아니면 어두운 그림자다. 발끝이 (x, y)다 */
function Standing({ x, y, lit = false }: { x: number; y: number; lit?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`} fill={lit ? "var(--ink)" : "var(--shade)"}>
      <circle cx={0} cy={-41} r={5.5} />
      <path d="M-8 -20v-7a8 8 0 0 1 16 0v7l-3 2V0h-4v-15h-2V0h-4v-18Z" />
    </g>
  )
}

/** 북극성(cx, cy)을 가운데 두고 별이 그린 선. `sweep`은 도는 각도다. 30분에 7.5도쯤 돌지만 그림은 알아보기 좋게 키운다 */
function StarArcs({ cx, cy, sweep, count = 46 }: { cx: number; cy: number; sweep: number; count?: number }) {
  const point = (radius: number, degree: number) => {
    const angle = (degree * Math.PI) / 180
    return `${(cx + radius * Math.cos(angle)).toFixed(1)} ${(cy + radius * Math.sin(angle)).toFixed(1)}`
  }
  return (
    <g>
      <g stroke="var(--star)" fill="none" strokeLinecap="round">
        {scatter(163, count, 360, 110).map((star, index) => {
          const radius = star.y + 5
          return (
            <path
              key={index}
              d={`M${point(radius, star.x)} A${radius} ${radius} 0 0 0 ${point(radius, star.x - sweep)}`}
              strokeWidth={Number((0.6 + star.b * 1.2).toFixed(1))}
              opacity={Number((0.4 + star.b * 0.6).toFixed(1))}
            />
          )
        })}
      </g>
      <circle cx={cx} cy={cy} r={1.8} fill="var(--star)" />
      <path d="M0 106q40 -14 80 -6t80 -4v24H0Z" fill="var(--shade)" />
    </g>
  )
}

function GalaxySteps() {
  return (
    <Screens
      id="galaxy-steps"
      items={[
        {
          label: "더보기에서 Expert RAW",
          screen: (
            <g>
              <rect x={5} y={6} width={50} height={108} fill="var(--night-1)" />
              {[0, 1, 2].map((row) =>
                [0, 1, 2].map((col) => (
                  <rect key={`${row}-${col}`} x={10 + col * 15} y={26 + row * 17} width={11} height={11} rx={3} fill="var(--night-3)" />
                )),
              )}
              <rect x={10} y={77} width={11} height={11} rx={3} fill="var(--star)" />
              <Ring x={15.5} y={82.5} r={9} />
              <rect x={5} y={98} width={50} height={16} fill="var(--night-0)" />
              <rect x={40} y={104} width={12} height={4} rx={2} fill="var(--star)" />
            </g>
          ),
        },
        {
          label: "위쪽의 별자리 아이콘",
          screen: (
            <g>
              <Viewfinder uid="galaxy-2" />
              <rect x={5} y={6} width={50} height={14} fill="var(--night-0)" />
              {[12, 21, 30].map((x) => (
                <circle key={x} cx={x} cy={13} r={2.4} fill="var(--ink-3)" />
              ))}
              <ConstellationIcon x={38.5} y={8.5} size={9} />
              <Ring x={43} y={13} r={7} />
            </g>
          ),
        },
        {
          label: "촬영 시간을 고르고 찍기",
          screen: (
            <g>
              <Viewfinder uid="galaxy-3" />
              <rect x={8} y={58} width={44} height={22} rx={5} fill="var(--night-3)" />
              {[0, 1, 2].map((index) => (
                <rect key={index} x={11.5 + index * 13} y={66} width={11} height={7} rx={3.5} fill={index === 2 ? "var(--star)" : "var(--night-1)"} />
              ))}
              <Ring x={30} y={100} r={9.5} />
            </g>
          ),
        },
      ]}
    />
  )
}

/** Expert RAW의 별자리 아이콘. 점 다섯을 이은 선과 작은 별 */
function ConstellationIcon({ x, y, size, color = "var(--star)" }: { x: number; y: number; size: number; color?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size / 24})`} stroke={color} strokeWidth={2} strokeLinecap="round" fill="none">
      <path d="M4 5l7 4 1 9 8-2" />
      {[
        [4, 5],
        [11, 9],
        [12, 18],
        [20, 16],
      ].map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={2} fill={color} />
      ))}
      <path d="M19 2v6M16 5h6" />
    </g>
  )
}

/** Expert RAW 위쪽 줄을 크게 그린 것. 해상도와 별자리 아이콘을 짚는다 */
function GalaxyTopbar() {
  return (
    <svg className="gd-wide" viewBox="0 0 340 132" aria-hidden="true">
      <rect width={340} height={132} rx={14} fill="var(--night-0)" />
      <g fill="none" stroke="var(--ink-3)" strokeWidth={2}>
        <circle cx={44} cy={44} r={11} />
        <path d="M44 38v6l4 3" strokeLinecap="round" />
        <circle cx={212} cy={44} r={11} />
        <circle cx={212} cy={44} r={4} />
      </g>
      <text x={108} y={50} textAnchor="middle" fontSize={18} fontWeight={600} fill="var(--ink)">
        12M
      </text>
      <text x={163} y={50} textAnchor="middle" fontSize={14} fill="var(--ink-3)">
        RAW
      </text>
      <ConstellationIcon x={270} y={30} size={28} />
      <rect x={80} y={26} width={56} height={36} rx={18} fill="none" stroke="var(--star)" strokeWidth={2} />
      <Ring x={284} y={44} r={23} />
      <g stroke="var(--star)" strokeWidth={1.5}>
        <path d="M108 64v18M284 69v13" />
      </g>
      <text x={108} y={102} textAnchor="middle" fontSize={14} fill="var(--ink)">
        해상도는 12M
      </text>
      <text x={276} y={102} textAnchor="middle" fontSize={14} fill="var(--ink)">
        별자리 아이콘
      </text>
    </svg>
  )
}

/** 겹치기. 거친 사진 여러 장이 깨끗한 한 장이 된다 */
function Stacking() {
  return (
    <div className="gd-panels" data-columns={2}>
      <Panel label="짧게 찍은 여러 장" sub="별이 적고 거칠어요">
        <span className="gd-stack">
          {[0, 1, 2].map((index) => (
            <SkyScene key={index} uid={`stacking-${index}`} className="gd-sky" seed={173} count={200} limit={0.45} noise={1} wash={0.25} ground="mountain" />
          ))}
        </span>
      </Panel>
      <Panel label="별에 맞춰 합친 한 장" sub="희미한 별도 살아나요">
        <SkyScene uid="stacking-done" className="gd-sky" seed={173} count={200} milkyWay={0.8} ground="mountain" />
      </Panel>
    </div>
  )
}

/** 가로 막대로 견주는 시간. `part`는 칸에서 차지하는 비율이다 */
function TimeBars({ rows }: { rows: ReadonlyArray<{ label: string; value: string; part: number; dim?: boolean }> }) {
  return (
    <div className="gd-bars">
      {rows.map((row) => (
        <div key={row.label} className="gd-bar">
          <span>{row.label}</span>
          <svg viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden="true">
            <rect width={200} height={20} rx={4} fill="var(--night-2)" />
            <rect width={200 * row.part} height={20} rx={4} fill={row.dim ? "var(--ink-3)" : "var(--star)"} />
          </svg>
          <b>{row.value}</b>
        </div>
      ))}
    </div>
  )
}

function CaptureTime() {
  return (
    <>
      <Scenes
        id="capture-time"
        items={[
          { label: "별이 쏟아지는 곳", seed: 181, count: 170, milkyWay: 0.7 },
          { label: "불빛이 많은 곳", seed: 181, count: 170, limit: 0.25, wash: 0.7, glow: 0.9, ground: "city" },
        ]}
      />
      <TimeBars
        rows={[
          { label: "어두운 곳", value: "12분", part: 1 },
          { label: "밝은 곳", value: "3분", part: 0.25, dim: true },
        ]}
      />
    </>
  )
}

function PortraitSteps() {
  return (
    <div className="gd-panels" data-columns={3}>
      <Panel label="플래시 3초" sub="가만히 서 있어요">
        <SkyScene uid="portrait-steps-0" className="gd-sky" seed={191} count={60} limit={0.3} ground="hills">
          <circle cx={80} cy={90} r={44} fill="var(--star)" opacity={0.12} />
          <circle cx={80} cy={90} r={30} fill="var(--star)" opacity={0.2} />
          <Standing x={80} y={112} lit />
        </SkyScene>
      </Panel>
      <Panel label="사람은 나가고" sub="별만 이어 찍어요">
        <SkyScene uid="portrait-steps-1" className="gd-sky" seed={191} count={170} milkyWay={0.6} ground="hills">
          <path d="M92 92h26m0 0l-7-6m7 6l-7 6" stroke="var(--star)" strokeWidth={2.5} strokeLinecap="round" fill="none" />
        </SkyScene>
      </Panel>
      <Panel label="합친 사진" sub="휴대폰이 합쳐요">
        <SkyScene uid="portrait-steps-2" className="gd-sky" seed={191} count={170} milkyWay={0.6} ground="hills">
          <Standing x={80} y={112} lit />
        </SkyScene>
      </Panel>
    </div>
  )
}

function TrailTime() {
  return (
    <div className="gd-panels" data-columns={3}>
      {[
        { label: "30분 찍으면", sub: "영상 6초", sweep: 12 },
        { label: "1시간 찍으면", sub: "영상 12초", sweep: 24 },
        { label: "2시간 찍으면", sub: "영상 24초", sweep: 48 },
      ].map((item, index) => (
        <Panel key={item.label} label={item.label} sub={item.sub}>
          <SkyScene uid={`trail-time-${index}`} className="gd-sky" count={0} ground="hills">
            <StarArcs cx={96} cy={62} sweep={item.sweep} />
          </SkyScene>
        </Panel>
      ))}
    </div>
  )
}

function IphoneSteps() {
  return (
    <Screens
      id="iphone-steps"
      items={[
        {
          label: "어두우면 야간 모드가 켜져요",
          screen: (
            <g>
              <Viewfinder uid="iphone-1" />
              <rect x={5} y={6} width={50} height={14} fill="var(--night-0)" />
              <circle cx={13} cy={13} r={4.5} fill="var(--star)" />
              <circle cx={15} cy={11.5} r={3.6} fill="var(--night-0)" />
              <Ring x={13} y={13} r={7} />
            </g>
          ),
        },
        {
          label: "노출을 최대로",
          screen: (
            <g>
              <Viewfinder uid="iphone-2" />
              <rect x={5} y={6} width={50} height={14} fill="var(--night-0)" />
              <path d="M12 78h32" stroke="var(--ink-3)" strokeWidth={1.5} />
              {[12, 20, 28, 36, 44].map((x) => (
                <path key={x} d={`M${x} 75v6`} stroke="var(--ink-3)" />
              ))}
              <path d="M44 73v10" stroke="var(--star)" strokeWidth={2.5} strokeLinecap="round" />
              <Ring x={44} y={78} r={8} />
            </g>
          ),
        },
        { label: "삼각대에 세우고 찍기", screen: <OnTripod uid="iphone-3" /> },
      ]}
    />
  )
}

/** 아이폰의 야간 모드로 찍는 세 가지. 별, 별 아래의 사람, 별이 옮겨 가는 영상 */
function IphoneModes() {
  return (
    <div className="gd-panels" data-columns={3}>
      <Panel label="사진" sub="별과 은하수">
        <SkyScene uid="iphone-modes-0" className="gd-sky" seed={211} count={180} milkyWay={0.8} ground="mountain" />
      </Panel>
      <Panel label="사람과 함께" sub="별 앞의 그림자">
        <SkyScene uid="iphone-modes-1" className="gd-sky" seed={211} count={150} ground="hills">
          <Standing x={80} y={112} />
        </SkyScene>
      </Panel>
      <Panel label="타임랩스" sub="별이 움직이는 영상">
        <SkyScene uid="iphone-modes-2" className="gd-sky" count={0} ground="hills">
          <DriftingStars shifts={[0, 12, 24]} />
        </SkyScene>
      </Panel>
    </div>
  )
}

/** 같은 별자리를 `shifts`만큼 옮겨 겹친 것. 마지막 자리만 밝고 지나온 자리는 흐리다 */
function DriftingStars({ shifts }: { shifts: readonly number[] }) {
  const stars = scatter(223, 34, 130, 70)
  return (
    <g>
      {shifts.map((shift, index) => (
        <g key={shift} transform={`translate(${shift} ${shift / 2})`} opacity={index === shifts.length - 1 ? 1 : 0.2 + index * 0.15}>
          <Stars stars={stars} scale={1.3} />
          <path d="M34 22l18 8 12 -6 16 14 2 16 22 2" stroke="var(--star)" strokeWidth={0.8} opacity={0.6} fill="none" />
          {[
            [34, 22],
            [52, 30],
            [64, 24],
            [80, 38],
            [82, 54],
            [104, 56],
          ].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={2.2} fill="var(--star)" />
          ))}
        </g>
      ))}
    </g>
  )
}

/** 같은 하늘을 손에 들고 찍은 것과 세워 찍은 것 */
function IphoneHold() {
  return (
    <Scenes
      id="iphone-hold"
      items={[
        { label: "손에 들고", sub: "짧게 열려요", seed: 227, count: 190, limit: 0.35, noise: 0.6, ground: "mountain" },
        { label: "삼각대에 세우고", sub: "오래 열려요", seed: 227, count: 190, milkyWay: 0.8, ground: "mountain" },
      ]}
    />
  )
}

function IphoneSilhouette() {
  return (
    <div className="gd-panels" data-columns={2}>
      <Panel label="불빛 없이" sub="사람이 그림자로">
        <SkyScene uid="iphone-silhouette-0" className="gd-sky" seed={229} count={170} milkyWay={0.8} ground="hills">
          <Standing x={80} y={108} />
        </SkyScene>
      </Panel>
      <Panel label="약한 빛을 비추면" sub="얼굴과 옷이 보여요">
        <SkyScene uid="iphone-silhouette-1" className="gd-sky" seed={229} count={120} limit={0.6} milkyWay={0.4} ground="hills">
          <circle cx={80} cy={86} r={32} fill="var(--star)" opacity={0.14} />
          <Standing x={80} y={108} lit />
        </SkyScene>
      </Panel>
    </div>
  )
}

function IphoneTimelapse() {
  return (
    <div className="gd-panels" data-columns={3}>
      {["처음", "한참 뒤", "더 뒤"].map((label, index) => (
        <Panel key={label} label={label}>
          <SkyScene uid={`iphone-timelapse-${index}`} className="gd-sky" count={0} ground="hills">
            <DriftingStars shifts={[index * 14]} />
          </SkyScene>
        </Panel>
      ))}
    </div>
  )
}

/** 직접 바꾸는 세 가지. 원본(RAW), 셔터 막대, ISO 막대 */
function IphoneTools() {
  const slider = (y: number, name: string, low: string, high: string, knob: number) => (
    <g>
      <text x={24} y={y + 5} fontSize={15} fontWeight={600} fill="var(--ink)">
        {name}
      </text>
      <path d={`M96 ${y}h220`} stroke="var(--ink-3)" strokeWidth={3} strokeLinecap="round" />
      <path d={`M96 ${y}H${knob}`} stroke="var(--star)" strokeWidth={3} strokeLinecap="round" />
      <circle cx={knob} cy={y} r={9} fill="var(--star)" />
      <text x={96} y={y + 26} fontSize={13} fill="var(--ink-2)">
        {low}
      </text>
      <text x={316} y={y + 26} textAnchor="end" fontSize={13} fill="var(--ink-2)">
        {high}
      </text>
    </g>
  )
  return (
    <svg className="gd-wide" viewBox="0 0 340 184" aria-hidden="true">
      <rect width={340} height={184} rx={14} fill="var(--night-0)" />
      <rect x={24} y={20} width={60} height={28} rx={14} fill="none" stroke="var(--star)" strokeWidth={2} />
      <text x={54} y={39} textAnchor="middle" fontSize={14} fontWeight={600} fill="var(--star)">
        RAW
      </text>
      <text x={96} y={39} fontSize={13} fill="var(--ink-2)">
        보정하기 좋은 원본
      </text>
      {slider(82, "셔터", "짧게, 어둡게", "길게, 밝게", 262)}
      {slider(140, "ISO", "불빛도 별도 작게", "둘 다 크게", 206)}
    </svg>
  )
}

/** 휴대폰이 움직일 때 나오는 십자선. 하나는 처음 자리, 하나는 지금 자리다 */
function IphoneCross() {
  const cross = (x: number, y: number, color: string) => <path d={`M${x - 14} ${y}h28M${x} ${y - 14}v28`} stroke={color} strokeWidth={2.5} strokeLinecap="round" />
  return (
    <div className="gd-panels" data-columns={2}>
      <Panel label="어긋났을 때" sub="휴대폰이 움직였어요">
        <SkyScene uid="iphone-cross-0" className="gd-sky" seed={233} count={120} limit={0.5} ground="hills">
          {cross(80, 60, "var(--ink-2)")}
          {cross(96, 48, "var(--star)")}
        </SkyScene>
      </Panel>
      <Panel label="겹쳤을 때" sub="이대로 기다려요">
        <SkyScene uid="iphone-cross-1" className="gd-sky" seed={233} count={120} limit={0.8} ground="hills">
          {cross(80, 60, "var(--star)")}
        </SkyScene>
      </Panel>
    </div>
  )
}

/** 땅 위의 가로등 둘. `spread`는 불빛이 번진 반지름(그림 단위)이고, ISO를 높인 사진일수록 크다 */
function Lamps({ spread }: { spread: number }) {
  return (
    <g fill="var(--warn)">
      {[34, 122].map((x) => (
        <g key={x}>
          <path d={`M${x} 90v16`} stroke="var(--ink-3)" strokeWidth={1.5} />
          <circle cx={x} cy={89} r={spread * 2} opacity={0.14} />
          <circle cx={x} cy={89} r={spread * 1.3} opacity={0.3} />
          <circle cx={x} cy={89} r={spread * 0.7} fill="var(--star)" />
        </g>
      ))}
    </g>
  )
}

function SettingEffects() {
  const pairs: ReadonlyArray<{ term: string; a: SceneItem; b: SceneItem }> = [
    {
      term: "ISO",
      a: { label: "낮게, 불빛도 별도 적게", limit: 0.4, children: <Lamps spread={3} /> },
      b: { label: "높게, 별은 많고 불빛은 크게", limit: 0.9, noise: 1, wash: 0.25, children: <Lamps spread={15} /> },
    },
    {
      term: "셔터",
      a: { label: "20초까지, 별이 점으로", limit: 0.8 },
      b: { label: "더 길게, 별이 궤적으로", limit: 0.8, trails: 9 },
    },
    {
      term: "초점",
      a: { label: "안 맞으면 뿌연 원", limit: 0.6, defocus: 1 },
      b: { label: "무한대면 또렷한 점", limit: 0.8 },
    },
    {
      term: "화이트밸런스",
      a: { label: "값이 낮으면 푸르게", limit: 0.8 },
      b: { label: "값이 높으면 누렇게", limit: 0.8 },
    },
  ]
  return (
    <div className="gd-effects">
      {pairs.map((pair, row) => (
        <div key={pair.term} className="gd-effect">
          <b className="gd-effect-term">{pair.term}</b>
          <div className="gd-panels" data-columns={2}>
            {[pair.a, pair.b].map(({ label, children, ...scene }, index) => (
              <Panel key={label} label={label}>
                <SkyScene {...scene} uid={`effects-${row}-${index}`} className="gd-sky" seed={113} count={110} ground="hills">
                  {pair.term === "화이트밸런스" ? (
                    <rect width={160} height={120} fill={index === 0 ? "var(--sky-clear)" : "var(--warn)"} opacity={0.22} />
                  ) : null}
                  {children}
                </SkyScene>
              </Panel>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function EditBeforeAfter() {
  return (
    <Scenes
      id="edit"
      items={[
        { label: "보정 전", sub: "흐리고 누래요", seed: 127, count: 170, limit: 0.35, milkyWay: 0.25, wash: 0.6, glow: 0.9, noise: 0.8, children: <rect width={160} height={120} fill="var(--warn)" opacity={0.14} /> },
        { label: "보정 후", sub: "하늘이 깊고 별이 또렷해요", seed: 127, count: 170, limit: 0.85, milkyWay: 0.85, noise: 0.15 },
      ]}
    />
  )
}

function PhotoMistakes() {
  return (
    <Scenes
      id="mistakes"
      items={[
        { label: "초점이 안 맞았을 때", sub: "별이 뿌연 원이에요", seed: 131, count: 120, limit: 0.6, defocus: 1.2 },
        { label: "렌즈에 김이 서렸을 때", sub: "빛이 번져요", seed: 131, count: 120, limit: 0.35, defocus: 0.6, wash: 0.55 },
        { label: "달이 밝을 때", sub: "희미한 별이 묻혀요", seed: 131, count: 120, limit: 0.12, wash: 0.5, moon: { x: 120, y: 28, r: 8, glow: 1 } },
      ]}
    />
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// 확인할 네 가지

function CheckIcon({ id }: { id: (typeof GUIDE_CHECKS)[number]["id"] }) {
  switch (id) {
    case "cloud":
      return (
        <svg {...ART}>
          <path d="M16 36h22a8 8 0 0 0 1-15.900A11 11 0 0 0 18 19.500a7.500 7.500 0 0 0-2 16.500Z" />
          <g className="lit">
            <path d="M44 6l1 2.500 2.500 1-2.500 1-1 2.500-1-2.500-2.500-1 2.500-1Z" />
          </g>
        </svg>
      )
    case "moon":
      return (
        <svg {...ART}>
          <path d="M33 8a16 16 0 1 0 12 26A13 13 0 0 1 33 8Z" />
          <g className="lit">
            <path d="M46 10v.1M50 20v.1" />
          </g>
        </svg>
      )
    case "place":
      return (
        <svg {...ART}>
          <path d="M4 42l14-20 8 10 10-16 16 26Z" />
          <g className="lit">
            <path d="M12 8l1 2.500 2.500 1-2.500 1-1 2.500-1-2.500-2.500-1 2.500-1Z" />
            <path d="M40 6v.1M30 10v.1" />
          </g>
        </svg>
      )
    case "time":
      return (
        <svg {...ART}>
          <path d="M6 32h44" />
          <path d="M18 32a10 10 0 0 1 20 0" strokeDasharray="3 3" />
          <path d="M22 40h12" />
          <g className="lit">
            <path d="M42 8l1 2.500 2.500 1-2.500 1-1 2.500-1-2.500-2.500-1 2.500-1Z" />
          </g>
        </svg>
      )
  }
}

/** 확인할 네 가지. 누르면 처음 가는 날 안내의 그 절로 간다 */
export function Checks({ local }: { local: boolean }) {
  return (
    <nav className="gd-checks" aria-label="확인할 네 가지">
      {GUIDE_CHECKS.map((check) => (
        <a key={check.id} href={`${local ? "" : guidePath("first-night")}#${check.section}`}>
          <span className="gd-art">
            <CheckIcon id={check.id} />
          </span>
          <b>{check.label}</b>
          <span>{check.sub}</span>
        </a>
      ))}
    </nav>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// AI에게 물어보기. Claude와 ChatGPT의 로고나 실제 화면은 옮기지 않고, 대화와 설정 칸을 단순한 모양으로만 그린다

/** AI가 별볼일에서 받아 보여 주는 카드. 장소 이름, 등급, 그 밤의 띠와 추천 시간, 별볼일로 가는 링크 */
function AnswerCard({ uid, ring = false, compact = false }: { uid: string; ring?: boolean; compact?: boolean }) {
  const night = GRADE_NIGHTS[0]
  return (
    <div className="gd-ai-card">
      <span className="gd-ai-when">토요일 밤</span>
      <b className="gd-ai-place">무주 적상산 전망대</b>
      <Rating level={night.level} compact={compact} />
      <MiniBand hours={night.hours} best={night.best} uid={uid} />
      <span className="gd-ai-link" data-ring={ring ? "" : undefined}>
        별볼일에서 보기
      </span>
    </div>
  )
}

function AiChat() {
  return (
    <div className="gd-chat">
      <p className="gd-bubble">이번 주말에 대전 근처에서 별 보러 갈 만한 곳 알려 줘</p>
      <p className="gd-reply">토요일 밤에 구름이 걷히는 곳이 있어요.</p>
      <AnswerCard uid="ai-chat-band" />
    </div>
  )
}

function AiQuestions() {
  return (
    <div className="gd-chat">
      {["주말에 갈 만한 곳 알려 줘", "안반데기는 언제가 제일 좋아?", "우리 동네 하늘은 얼마나 밝아?"].map((question) => (
        <p key={question} className="gd-bubble">
          {question}
        </p>
      ))}
    </div>
  )
}

/** 설정 칸 하나. 이름과 적힌 값, 짚을 칸이면 테두리 */
function Field({ name, value, mark = false, mono = false }: { name: string; value: string; mark?: boolean; mono?: boolean }) {
  return (
    <div className="gd-field" data-mark={mark ? "" : undefined}>
      <span className="gd-field-name">{name}</span>
      <span className="gd-field-value" data-mono={mono ? "" : undefined}>
        {value}
      </span>
    </div>
  )
}

function AiAddress() {
  return (
    <div className="gd-form">
      <div className="gd-field gd-field-row" data-mark="">
        <span className="gd-field-value" data-mono="">
          {MCP_URL}
        </span>
        <span className="gd-pill">주소 복사</span>
      </div>
    </div>
  )
}

function AiClaude() {
  return (
    <div className="gd-form">
      <div className="gd-form-head">
        <b>커넥터</b>
        <span className="gd-pill" data-mark="">
          커스텀 커넥터 추가
        </span>
      </div>
      <Field name="이름" value="별볼일" />
      <Field name="주소" value={MCP_URL} mono mark />
    </div>
  )
}

function AiChatgpt() {
  return (
    <div className="gd-form">
      <div className="gd-form-head">
        <b>사용자 지정 MCP 서버 추가</b>
      </div>
      <Field name="이름" value="별볼일" />
      <Field name="서버 URL" value={MCP_URL} mono />
      <Field name="인증" value="인증 없음" mark />
      <span className="gd-pill gd-form-go">플러그인으로 생성</span>
    </div>
  )
}

function AiTools() {
  return (
    <div className="gd-tools">
      <span className="gd-field-value gd-tools-url" data-mono="">
        {MCP_URL}
      </span>
      <svg className="gd-tools-lines" viewBox="0 0 300 32" preserveAspectRatio="none" aria-hidden="true">
        {[30, 90, 150, 210, 270].map((x) => (
          <path key={x} d={`M150 0C150 16 ${x} 16 ${x} 32`} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} />
        ))}
      </svg>
      <ul className="gd-tools-list">
        {["Claude", "ChatGPT", "Gemini CLI", "Cursor", "VS Code"].map((tool) => (
          <li key={tool}>{tool}</li>
        ))}
      </ul>
    </div>
  )
}

function AiLimits() {
  return (
    <div className="gd-panels" data-columns={2}>
      <Panel label="AI의 답" sub="별볼일 링크가 붙어 있어요">
        <AnswerCard uid="ai-limits-band" ring compact />
      </Panel>
      <Panel label="별볼일" sub="떠나기 전에 다시 봐요">
        <div className="gd-ai-card">
          <span className="gd-ai-when">최신 예보</span>
          <b className="gd-ai-place">무주 적상산 전망대</b>
          <Rating level={GRADE_NIGHTS[1].level} compact />
          <MiniBand hours={GRADE_NIGHTS[1].hours} best={GRADE_NIGHTS[1].best} uid="ai-limits-now" />
        </div>
      </Panel>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------------

const DRAWINGS: Record<Exclude<GuideFigureId, GuidePhotoId | "checks">, () => ReactNode> = {
  "cloud-amounts": CloudAmounts,
  "clear-run": ClearRun,
  "moon-month": MoonMonth,
  "half-moon": HalfMoon,
  "moon-pair": MoonPair,
  horizons: Horizons,
  twilight: Twilight,
  packing: Packing,
  dew: Dew,
  "dark-adapt": DarkAdapt,
  "red-light": RedLight,
  "red-screen": RedScreen,
  parking: Parking,
  "grade-nights": GradeNights,
  "sky-classes": SkyClasses,
  "forecast-week": ForecastWeek,
  "milky-way-height": MilkyWayHeight,
  "camera-gear": PhotoGear,
  "galaxy-steps": GalaxySteps,
  "galaxy-modes": GalaxyModes,
  "galaxy-topbar": GalaxyTopbar,
  stacking: Stacking,
  "capture-time": CaptureTime,
  "portrait-steps": PortraitSteps,
  "trail-time": TrailTime,
  "iphone-steps": IphoneSteps,
  "iphone-modes": IphoneModes,
  "iphone-hold": IphoneHold,
  "iphone-silhouette": IphoneSilhouette,
  "iphone-timelapse": IphoneTimelapse,
  "iphone-tools": IphoneTools,
  "iphone-cross": IphoneCross,
  "setting-effects": SettingEffects,
  "edit-before-after": EditBeforeAfter,
  "camera-mistakes": PhotoMistakes,
  "ai-chat": AiChat,
  "ai-questions": AiQuestions,
  "ai-address": AiAddress,
  "ai-claude": AiClaude,
  "ai-chatgpt": AiChatgpt,
  "ai-tools": AiTools,
  "ai-limits": AiLimits,
}

function Credit({ id }: { id: GuidePhotoId }) {
  const photo = GUIDE_PHOTOS[id]
  return photo.url ? (
    <a className="gd-credit" href={photo.url} target="_blank" rel="noopener noreferrer">
      사진: {photo.credit}
    </a>
  ) : (
    <span className="gd-credit">
      {photo.video ? "영상" : id === "photo-light-map" ? "그림" : "사진"}: {photo.credit}
    </span>
  )
}

/** 사진. 맨 위의 큰 사진만 먼저 받고 나머지는 화면에 다가올 때 받는다. 크기를 적어 두어 받기 전에도 자리가 잡혀 있다 */
export function Photo({ id, alt, hero = false, sizes }: { id: GuidePhotoId; alt: string; hero?: boolean; sizes: string }) {
  const photo = GUIDE_PHOTOS[id]
  const srcSet = photo.small.src === photo.src ? undefined : `${photo.small.src} ${photo.small.width}w, ${photo.src} ${photo.width}w`
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="gd-photo"
      src={photo.src}
      srcSet={srcSet}
      sizes={srcSet ? sizes : undefined}
      width={photo.width}
      height={photo.height}
      alt={alt}
      loading={hero ? "eager" : "lazy"}
      fetchPriority={hero ? "high" : undefined}
      decoding={hero ? undefined : "async"}
    />
  )
}

/** 소리 없는 짧은 영상. 누르기 전에는 마지막 장면만 보이고 영상은 받지 않는다 */
function Clip({ id, src, alt }: { id: GuidePhotoId; src: string; alt: string }) {
  const photo = GUIDE_PHOTOS[id]
  return (
    <video className="gd-photo gd-clip" poster={photo.src} width={photo.width} height={photo.height} controls muted playsInline preload="none" aria-label={alt}>
      <source src={src} type="video/mp4" />
    </video>
  )
}

/** 그림 하나와 그 설명. 그리는 그림은 통째로 한 장의 그림(`role="img"`)으로 읽힌다 */
export function Figure({ figure, hero = false, local = false }: { figure: GuideFigure; hero?: boolean; local?: boolean }) {
  const { id } = figure
  let visual: ReactNode
  if (isGuidePhoto(id)) {
    const portrait = GUIDE_PHOTOS[id].height > GUIDE_PHOTOS[id].width
    const video = GUIDE_PHOTOS[id].video
    visual = video ? (
      <Clip id={id} src={video} alt={figure.alt} />
    ) : (
      <Photo id={id} alt={figure.alt} hero={hero} sizes={hero ? "(min-width: 1080px) 1040px, 100vw" : portrait ? "(min-width: 1080px) 360px, 80vw" : "(min-width: 1080px) 520px, 100vw"} />
    )
  } else if (id === "checks") {
    visual = <Checks local={local} />
  } else {
    const Drawing = DRAWINGS[id]
    visual = (
      <div className="gd-vis" role="img" aria-label={figure.alt}>
        <Drawing />
      </div>
    )
  }
  return (
    <figure className={`gd-fig${hero ? " gd-hero" : ""}`} data-figure={id} data-portrait={isGuidePhoto(id) && GUIDE_PHOTOS[id].height > GUIDE_PHOTOS[id].width ? "" : undefined}>
      {visual}
      <figcaption className="gd-cap">
        {figure.caption}
        {isGuidePhoto(id) ? <Credit id={id} /> : null}
      </figcaption>
    </figure>
  )
}

