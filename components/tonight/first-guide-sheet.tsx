"use client"

import { useEffect, useState, type ReactNode } from "react"
import { FIRST_NIGHT_BEFORE, FIRST_NIGHT_THERE, PHONE_SCREEN_TIP, guidePath, type GuideTip } from "@/lib/guides/content"
import { firstGuideHidden, setFirstGuideHidden } from "@/lib/tonight/first-visit"
import { Sheet } from "./sheet"

/** 그림의 선. 색은 CSS가 정한다(`.fg-art`). 불빛은 `lit`, 빨간 셀로판과 적색 화면은 `red` */
const ART = {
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
function ColdArt() {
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
function CarArt() {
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
function TorchArt() {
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
function PhoneArt() {
  return (
    <svg {...ART}>
      <rect x="17" y="4" width="22" height="40" rx="4" />
      <rect className="red-fill" x="20.5" y="9" width="15" height="28" rx="1" stroke="none" />
      <path d="M26 40.500h4" />
    </svg>
  )
}

/** 어둠에 익은 눈과 별 */
function EyeArt() {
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
function MatArt() {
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
const TIP_ART: Record<string, ReactNode> = {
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

/*
 * 관측지에서 지킬 것. 눈이 어둠에 적응하는 데 걸리는 시간은 시트에는 숫자로 적지 않는다. 흰 불빛보다 빨간빛이 덜 방해하고
 * 밝은 빛을 본 뒤 다시 적응하는 데 수십 분이 걸린다는 것은 Lamb & Pugh, "Dark adaptation and the retinoid cycle of vision",
 * Progress in Retinal and Eye Research 23 (2004)에 있다. 화면에 "몇 분"을 적으려면 그 값을 여기서 다시 확인한다.
 * 페이지(`/guide/first-night`)는 "추천 기준과 출처"에 있는 Webvision의 5~8분과 40분을 적는다
 */

function Tips({ items }: { items: readonly GuideTip[] }) {
  return (
    <ul className="fg-tips">
      {items.map((tip) => (
        <li key={tip.id} className="fg-tip">
          <span className="fg-art">{TIP_ART[tip.id]}</span>
          <span className="fg-text">
            <b>{tip.title}</b>
            <span>{tip.body}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

interface FirstGuideSheetProps {
  redScreen: boolean
  onRedScreen: (on: boolean) => void
  onClose: () => void
}

function localStore(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/**
 * 처음 별 보러 가는 사람에게 보여 주는 안내. 사이트에 들어올 때마다 뜨고, 다시 보지 않기를 고르면 설정에서만 연다.
 * 가기 전에 확인할 것과 관측지에서 지킬 것을 그림 한 장과 두어 문장으로 적는다. 문구는 다녀온 사람이 일러 주듯 쓴다
 */
export function FirstGuideSheet({ redScreen, onRedScreen, onClose }: FirstGuideSheetProps) {
  // 다시 보지 않기는 고르는 즉시 남긴다. 닫는 길이 여럿(버튼, 바깥, 뒤로 가기)이라 닫을 때 남기면 빠지는 길이 생긴다
  const [hidden, setHidden] = useState(false)
  useEffect(() => setHidden(firstGuideHidden(localStore())), [])
  const toggleHidden = (next: boolean) => {
    if (setFirstGuideHidden(localStore(), next)) setHidden(next)
  }
  return (
    <Sheet title="처음 별 보러 간다면" onClose={onClose}>
      <div className="fg">
        <section>
          <h3>가기 전에</h3>
          <Tips items={FIRST_NIGHT_BEFORE} />
        </section>
        <section>
          <h3>도착해서</h3>
          <Tips items={FIRST_NIGHT_THERE} />
          <div className="fg-tip fg-phone">
            <span className="fg-art">
              <PhoneArt />
            </span>
            <span className="fg-text">
              <b>{PHONE_SCREEN_TIP.title}</b>
              <span>{PHONE_SCREEN_TIP.body} 여기서 화면을 붉게 바꿔 두세요.</span>
              <button type="button" className="btn" aria-pressed={redScreen} onClick={() => onRedScreen(!redScreen)}>
                {redScreen ? "적색 화면 끄기" : "적색 화면 켜기"}
              </button>
            </span>
          </div>
        </section>
        {/* 시트에 없는 것(구름, 달, 어두운 곳과 시간 고르기)은 페이지에 있다. 시트를 다 읽은 사람만 보도록 맨 끝에 한 줄로 둔다 */}
        <a className="fg-more" href={guidePath("first-night")}>
          구름, 달, 어두운 곳 고르는 법까지 읽기
        </a>
        {/* 내용을 끝까지 내리지 않아도 보이도록 시트 아래에 붙여 둔다 */}
        <div className="fg-foot">
          <label className="fg-again">
            <input type="checkbox" checked={hidden} onChange={(event) => toggleHidden(event.target.checked)} />
            다시 보지 않기
          </label>
          <button type="button" className="btn primary" onClick={onClose}>
            확인했어요
          </button>
        </div>
      </div>
    </Sheet>
  )
}
