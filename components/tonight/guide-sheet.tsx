"use client"

import { useState } from "react"
import { PHOTO_AFTER, PHOTO_BRING, PHOTO_MISTAKES, PHOTO_PHONES, guidePath, type Phone } from "@/lib/guides/content"
import { Sheet } from "./sheet"

/**
 * 휴대폰으로 별 사진 찍기. 기종을 골라 그 기종의 순서와 설정만 보여 준다.
 * 글은 `lib/guides/content.ts`에 있고 `/guide/phone-photo` 페이지도 같은 글을 쓴다. 갤럭시에는
 * 시트에 없는 기능(천체 인물 사진, 별 궤적)이 있어서 갤럭시를 고르면 `/guide/galaxy`로 가는 줄을 둔다
 */
export function GuideSheet({ onClose }: { onClose: () => void }) {
  const [phone, setPhone] = useState<Phone>("galaxy")
  const guide = PHOTO_PHONES[phone]
  return (
    <Sheet title="별 사진 찍기" onClose={onClose}>
      <div className="guide">
        <section>
          <h3>챙길 것</h3>
          <ul className="guide-list">
            {PHOTO_BRING.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
        <section>
          <div className="seg" role="group" aria-label="휴대폰">
            {(Object.keys(PHOTO_PHONES) as Phone[]).map((value) => (
              <button key={value} type="button" aria-pressed={phone === value} onClick={() => setPhone(value)}>
                {PHOTO_PHONES[value].label}
              </button>
            ))}
          </div>
          <ol className="guide-steps">
            {guide.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          {guide.intro ? <p className="guide-note">{guide.intro}</p> : null}
          <dl className="guide-table">
            {guide.settings.map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p className="guide-note">{guide.note}</p>
          {phone === "galaxy" ? (
            <a className="fg-more" href={guidePath("galaxy")}>
              사람과 함께 찍기, 별 궤적 영상
            </a>
          ) : null}
        </section>
        <section>
          <h3>찍고 나서</h3>
          <p className="guide-note">{PHOTO_AFTER}</p>
        </section>
        <section>
          <h3>자주 하는 실수</h3>
          <ul className="guide-list">
            {PHOTO_MISTAKES.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </div>
    </Sheet>
  )
}
