/**
 * 별 보기 안내의 선 그림. "처음 별 보러 간다면" 시트와 `/guide/first-night` 페이지가 함께 쓴다.
 * 상태가 없는 SVG라 서버에서 그려도 되고 시트(클라이언트)에서 불러도 된다. 색은 CSS가 정한다(`.fg-art`, `.gd-art`).
 */
import type { ReactNode } from "react"

/** 그림의 선. 색은 CSS가 정한다(`.fg-art`). 불빛은 `lit`, 빨간 셀로판과 적색 화면은 `red` */
export const ART = {
  viewBox: "0 0 56 48",
  fill: "none",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const

/** 지도 표식 안의 물음표. 적힌 정보가 현장과 다를 수 있다 */
function ReferenceArt() {
  return (
    <svg {...ART}>
      <path d="M28 43S15 30.5 15 20a13 13 0 0 1 26 0c0 10.5-13 23-13 23Z" />
      <path d="M24.5 17.500a3.5 3.5 0 1 1 5.3 3c-1.2.7-1.8 1.5-1.8 2.8" />
      <path d="M28 27.500v.1" />
    </svg>
  )
}

/** 새로 선 가로등 */
function LampArt() {
  return (
    <svg {...ART}>
      <path d="M18 43V15a8 8 0 0 1 8-8h4" />
      <path d="M12 43h12" />
      <path d="M30 5h10l-1.5 6h-7Z" />
      <g className="lit">
        <path d="M35 16v6" />
        <path d="M28.5 15l-3 5" />
        <path d="M41.5 15l3 5" />
      </g>
    </svg>
  )
}

/** 주차장 표지판 */
function ParkingArt() {
  return (
    <svg {...ART}>
      <rect x="17" y="5" width="22" height="22" rx="4" />
      <path d="M24.5 21.500V10.500h4.700a3.7 3.7 0 0 1 0 7.400h-4.7" />
      <path d="M28 27v16" />
      <path d="M18 43h20" />
    </svg>
  )
}

/** 낮은 온도계와 눈 결정 */
export function ColdArt() {
  return (
    <svg {...ART}>
      <path d="M17 28V10a4 4 0 0 1 8 0v18a8 8 0 1 1-8 0Z" />
      <path d="M21 31v-5" />
      <circle cx="21" cy="35" r="2.5" fill="currentColor" stroke="none" />
      <path d="M40 9v14" />
      <path d="M34 12.500l12 7" />
      <path d="M46 12.500l-12 7" />
    </svg>
  )
}

/** 옆에서 본 차와 낮게 깔린 짧은 불빛 */
export function CarArt() {
  return (
    <svg {...ART}>
      <path d="M5 33v-6l5-2 4-8h14l7 8 5 1.500a2 2 0 0 1 1.5 2V33" />
      <path d="M5 33h3.500M17.5 33h10M36.5 33h5" />
      <circle cx="13" cy="33.5" r="4" />
      <circle cx="32" cy="33.5" r="4" />
      <g className="lit">
        <path d="M45 30l6 2.5" />
        <path d="M45 33.500l4 4" />
      </g>
    </svg>
  )
}

/** 아래를 비추는 손전등. 앞에 빨간 셀로판을 붙였다 */
export function TorchArt() {
  return (
    <svg {...ART}>
      <rect x="23.5" y="4" width="9" height="15" rx="2" />
      <path d="M21 19h14l3 7H18Z" />
      <g className="red">
        <path d="M18 26h20" strokeWidth="4" />
        <path d="M21 32l-3 10" />
        <path d="M28 32v11" />
        <path d="M35 32l3 10" />
      </g>
    </svg>
  )
}

/** 화면을 붉게 한 휴대폰 */
export function PhoneArt() {
  return (
    <svg {...ART}>
      <rect x="17" y="4" width="22" height="40" rx="4" />
      <rect className="red-fill" x="20.5" y="9" width="15" height="28" rx="1" stroke="none" />
      <path d="M26 40.500h4" />
    </svg>
  )
}

/** 어둠에 익은 눈과 별 */
export function EyeArt() {
  return (
    <svg {...ART}>
      <path d="M6 29s8-11 22-11 22 11 22 11-8 11-22 11S6 29 6 29Z" />
      <circle cx="28" cy="29" r="5.5" />
      <g className="lit">
        <path d="M14 5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1Z" />
        <path d="M43 3l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.800Z" />
        <path d="M29 8.500v.1" />
      </g>
    </svg>
  )
}

/** 묶어서 들고 가는 봉투 */
function BagArt() {
  return (
    <svg {...ART}>
      <path d="M22 19c-5 4-8 9-8 15a8 8 0 0 0 8 8h12a8 8 0 0 0 8-8c0-6-3-11-8-15Z" />
      <path d="M22 19l-3-8 5 2 4-4 4 4 5-2-3 8" />
    </svg>
  )
}

/** 바닥에 편 돗자리와 그 위의 별 */
export function MatArt() {
  return (
    <svg {...ART}>
      <path d="M6 40l10-14h34l-10 14Z" />
      <path d="M17 40l10-14" />
      <path d="M29 40l10-14" />
      <g className="lit">
        <path d="M20 6l1.2 3 3 1.2-3 1.2-1.2 3-1.2-3-3-1.2 3-1.2Z" />
        <path d="M38 9l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8Z" />
        <path d="M30 4v.1" />
      </g>
    </svg>
  )
}

/** 안내마다의 그림. 글은 `lib/guides/content.ts`에 있고 `/guide/first-night` 페이지도 같은 글을 쓴다 */
export const TIP_ART: Record<string, ReactNode> = {
  reference: <ReferenceArt />,
  reviews: <LampArt />,
  roadview: <ParkingArt />,
  layers: <ColdArt />,
  mat: <MatArt />,
  car: <CarArt />,
  torch: <TorchArt />,
  eyes: <EyeArt />,
  quiet: <BagArt />,
}
