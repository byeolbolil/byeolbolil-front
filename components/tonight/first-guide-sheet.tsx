"use client"

import { useEffect, useState } from "react"
import { FIRST_NIGHT_BEFORE, FIRST_NIGHT_THERE, PHONE_SCREEN_TIP, guidePath, type GuideTip } from "@/lib/guides/content"
import { firstGuideHidden, setFirstGuideHidden } from "@/lib/tonight/first-visit"
import { PhoneArt, TIP_ART } from "@/components/guide/tip-art"
import { Sheet } from "./sheet"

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
