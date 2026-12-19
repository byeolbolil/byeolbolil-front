/**
 * 머리 그림이 사진이 아닌 안내의 작은 그림. 안내 모음의 칸과 첫 화면의 안내 칸에서 사진 대신 쓴다.
 * 첫 화면(브라우저에서 그리는 화면)에서도 쓰므로 `figures.tsx`를 끌어오지 않게 따로 둔다. 색은 토큰만 쓴다.
 */
import type { ReactNode } from "react"
import type { GuideFigureId } from "@/lib/guides/content"

/** 대화 그림. 위에 질문 말풍선, 아래에 별 셋과 밤 띠가 있는 카드 */
function ChatThumb() {
  return (
    <svg className="gd-thumb" viewBox="0 0 150 100" aria-hidden="true">
      <rect width={150} height={100} fill="var(--night-0)" />
      <rect x={54} y={10} width={84} height={20} rx={10} fill="var(--night-3)" />
      <path d="M64 20h52" stroke="var(--ink-2)" strokeWidth={3} strokeLinecap="round" />
      <rect x={12} y={38} width={110} height={52} rx={8} fill="var(--night-2)" />
      <path d="M22 50h46" stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
      <g fill="var(--star)">
        {[24, 34, 44].map((x) => (
          <path key={x} transform={`translate(${x} 62)`} d="M0 -4.5l1.3 2.8 3 .4-2.2 2.1.5 3L0 2.4-2.6 3.8l.5-3-2.2-2.1 3-.4Z" />
        ))}
      </g>
      <rect x={20} y={72} width={94} height={10} rx={4} fill="var(--night-1)" />
      <rect x={28} y={72} width={46} height={10} rx={4} fill="none" stroke="var(--star)" strokeWidth={1.5} />
    </svg>
  )
}

const THUMBS: Partial<Record<GuideFigureId, () => ReactNode>> = {
  "ai-chat": ChatThumb,
}

export function ThumbArt({ id }: { id: GuideFigureId }) {
  const Thumb = THUMBS[id]
  return Thumb ? <Thumb /> : null
}
