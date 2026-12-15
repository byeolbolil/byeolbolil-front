/** 화면에 쓰는 작은 그림들. 목업의 SVG를 옮겼다. */

const STROKE = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  "aria-hidden": true,
} as const

/** 다섯 꼭짓점 별의 경로. 등급 표시와 지도 표식이 같이 쓴다. */
function starPath(cx: number, cy: number, outer: number, inner: number): string {
  let d = ""
  for (let k = 0; k < 10; k++) {
    const radius = k % 2 ? inner : outer
    const angle = -Math.PI / 2 + (k * Math.PI) / 5
    d += `${k ? "L" : "M"}${(cx + radius * Math.cos(angle)).toFixed(2)},${(cy + radius * Math.sin(angle)).toFixed(2)}`
  }
  return `${d}Z`
}

export const STAR_PATH = starPath(12, 12, 11, 4.6)

export function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={STAR_PATH} fill={filled ? "var(--star)" : "var(--star-dim)"} />
    </svg>
  )
}

export function CloudIcon() {
  return (
    <svg {...STROKE}>
      <path d="M7 18h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 7 10.5 3.75 3.75 0 0 0 7 18Z" />
    </svg>
  )
}

export function MoonIcon() {
  return (
    <svg {...STROKE}>
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
    </svg>
  )
}

export function SkyIcon() {
  return (
    <svg {...STROKE}>
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M12 8.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" />
    </svg>
  )
}

/** 은하수. 비스듬한 띠와 그 안의 별 몇 개 */
export function MilkyWayIcon() {
  return (
    <svg {...STROKE}>
      <path d="M3 17c4-1 6-4 9-7s5-5 9-6M3 20c5-1 8-4 11-7s5-4 7-4.5" />
      <path d="M9 12.5h.01M14 9h.01M16.5 12h.01" strokeWidth={2.6} strokeLinecap="round" />
    </svg>
  )
}

/** 별똥별. 유성우와 월식 같은 날짜가 정해진 현상에 쓴다 */
export function MeteorIcon() {
  return (
    <svg {...STROKE} strokeLinecap="round">
      <path d="M4 4l9 9M7 3l6 6M3 8l5 5" opacity={0.55} />
      <circle cx="16.5" cy="16.5" r="3.2" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function ChevronIcon() {
  return (
    <svg {...STROKE} strokeWidth={2}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}

export function CloseIcon() {
  return (
    <svg {...STROKE} strokeWidth={2} strokeLinecap="round">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  )
}

export function ClockIcon() {
  return (
    <svg {...STROKE} strokeLinecap="round">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  )
}

export function CityIcon() {
  return (
    <svg {...STROKE} strokeLinejoin="round">
      <path d="M4 20V10l5-3v13M9 20V5l6 3v12M15 20v-8l5 2v6M3 20h18" />
    </svg>
  )
}

export function CarIcon() {
  return (
    <svg {...STROKE} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 16V12l2-5h10l2 5v4M3.5 16h17M7 16v2M17 16v2M7.5 12.5h.01M16.5 12.5h.01" />
    </svg>
  )
}

/** 주의 사항 앞에 놓는 느낌표 */
export function AlertIcon() {
  return (
    <svg {...STROKE} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4 3.5 19h17L12 4Z" />
      <path d="M12 10v4.5M12 17h.01" />
    </svg>
  )
}

/** 삼각대 위의 망원경. 천문대와 과학관 목록에 쓴다 */
export function TelescopeIcon() {
  return (
    <svg {...STROKE} strokeLinecap="round" strokeLinejoin="round">
      <path d="m4.5 12.5 11-5.5 1.8 3.6-11 5.5-1.8-3.6ZM15.5 7l3-1.5 1.8 3.6-3 1.5M11 14.5 8 21M11 14.5l3 6.5M11 14.5V21" />
    </svg>
  )
}

export function PinIcon() {
  return (
    <svg {...STROKE} strokeLinejoin="round">
      <path d="M12 21s6.5-5.6 6.5-10.5a6.5 6.5 0 0 0-13 0C5.5 15.4 12 21 12 21Z" />
      <circle cx="12" cy="10.5" r="2.3" />
    </svg>
  )
}

export function PersonIcon() {
  return (
    <svg {...STROKE} strokeLinecap="round">
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 19.5a7 7 0 0 1 14 0" />
    </svg>
  )
}

export function CameraIcon({ className }: { className?: string }) {
  return (
    <svg {...STROKE} strokeLinejoin="round" className={className}>
      <path d="M4 8.5h3l1.5-2.5h7L17 8.5h3v10H4z" />
      <circle cx="12" cy="13" r="3.2" />
    </svg>
  )
}

/** 연필. 고른 것을 고친다 */
export function PencilIcon() {
  return (
    <svg {...STROKE} strokeLinecap="round" strokeLinejoin="round">
      <path d="M15.5 5.5l3 3L9 18H6v-3z" />
      <path d="M13.5 7.5l3 3" />
    </svg>
  )
}

/** 책갈피. 내 장소를 뜻한다. 저장한 곳은 속을 채운다 */
export function TrashIcon() {
  return (
    <svg {...STROKE} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 11v5M13.5 11v5" />
    </svg>
  )
}

/** 큰 사진 보기의 앞뒤 화살표. 오른쪽(다음)을 가리키고, 앞은 돌려서 쓴다 */
export function ArrowIcon() {
  return (
    <svg {...STROKE} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="m9 5 7 7-7 7" />
    </svg>
  )
}

export function BookmarkIcon({ filled }: { filled: boolean }) {
  return (
    <svg {...STROKE} strokeLinejoin="round" fill={filled ? "currentColor" : "none"}>
      <path d="M6.5 3.5h11v17L12 16.8l-5.5 3.7Z" />
    </svg>
  )
}

/** 종. 장소마다 좋은 밤 알림을 켜고 끄는 버튼에 쓴다 */
export function BellIcon({ filled }: { filled: boolean }) {
  return (
    <svg {...STROKE} strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15Z" fill={filled ? "currentColor" : "none"} />
      <path d="M10 21a2.2 2.2 0 0 0 4 0" />
    </svg>
  )
}

/** 달력. 이번 주 보기에 쓴다 */
export function CalendarIcon() {
  return (
    <svg {...STROKE} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4" />
    </svg>
  )
}

/** 펼친 책. 별 보기 안내 페이지로 가는 링크 */
export function BookIcon() {
  return (
    <svg {...STROKE} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 6.5C10 5 7.5 4.5 4 4.5v14c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2v-14c-3.5 0-6 .5-8 2zM12 6.5v14" />
    </svg>
  )
}

/** 실험 기능 표시(삼각 플라스크) */
export function FlaskIcon() {
  return (
    <svg {...STROKE} strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 3h6M10 3v6l-5.2 9.2A1.9 1.9 0 0 0 6.5 21h11a1.9 1.9 0 0 0 1.7-2.8L14 9V3M7.6 15h8.8" />
    </svg>
  )
}

/** 새 창으로 여는 바깥 링크 */
export function ExternalIcon() {
  return (
    <svg {...STROKE} strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 5H6.5A1.5 1.5 0 0 0 5 6.5v11A1.5 1.5 0 0 0 6.5 19h11a1.5 1.5 0 0 0 1.5-1.5V14M14 5h5v5M19 5l-8 8" />
    </svg>
  )
}

/** 영상 미리보기 위에 얹는 재생 표시 */
export function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="oklch(0.1 0.02 268 / 0.62)" />
      <path d="M9.6 7.4v9.2l7.4-4.6z" fill="currentColor" />
    </svg>
  )
}

export function SearchIcon() {
  return (
    <svg {...STROKE} strokeWidth={2} strokeLinecap="round">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  )
}

export function TonightTabIcon() {
  return (
    <svg className="ico" {...STROKE}>
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
      <path d="M17 3v3M15.5 4.5h3" />
    </svg>
  )
}

export function MapTabIcon() {
  return (
    <svg className="ico" {...STROKE}>
      <path d="m9 4-5 2v14l5-2 6 2 5-2V4l-5 2-6-2Z" />
      <path d="M9 4v14M15 6v14" />
    </svg>
  )
}

/** 후기 탭. 산 위에 별이 뜬 사진 한 장 */
export function FeedTabIcon() {
  return (
    <svg className="ico" {...STROKE} strokeLinejoin="round">
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <path d="m3.5 16.5 5-5 4 4 2.5-2.5 5.5 5" />
      <circle cx="15.5" cy="9" r="1.3" />
    </svg>
  )
}

export function MineTabIcon() {
  return (
    <svg className="ico" {...STROKE}>
      <path d="M6 3h12v18l-6-4-6 4Z" />
    </svg>
  )
}

export function SettingsIcon({ className }: { className?: string }) {
  return (
    <svg className={className} {...STROKE} strokeLinecap="round">
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </svg>
  )
}

export function ShareIcon() {
  return (
    <svg {...STROKE}>
      <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12" strokeLinecap="round" />
    </svg>
  )
}
