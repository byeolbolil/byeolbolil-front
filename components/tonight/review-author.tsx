"use client"

import { moonLitPath } from "@/lib/tonight/moon"
import { MOON_SHAPES, isMoonStage, moonLabel, type MoonStage } from "@/lib/tonight/profile"

const RADIUS = 9

/**
 * 다녀온 밤이 쌓인 만큼 차오르는 달. 월령 달력과 같은 방식으로 밝은 면을 그린다. 글자 칭호는 붙이지 않고,
 * 몇 밤인지는 툴팁과 읽어 주는 말로만 한다. 몇 밤인지 알면(프로필) `nights`를 준다.
 */
export function MoonBadge({ stage, nights, size = 16 }: { stage: MoonStage; nights?: number; size?: number }) {
  const label = moonLabel(stage, nights)
  const { fraction } = MOON_SHAPES[stage]
  return (
    <svg className="moon-badge" data-stage={stage} viewBox="0 0 24 24" width={size} height={size} role="img" aria-label={label}>
      <title>{label}</title>
      <circle className="moon-face" cx={12} cy={12} r={RADIUS} />
      {fraction >= 1 ? (
        <circle className="moon-lit" cx={12} cy={12} r={RADIUS} />
      ) : fraction > 0 ? (
        <path className="moon-lit" d={moonLitPath(12, 12, RADIUS, fraction, true)} />
      ) : null}
    </svg>
  )
}

interface ReviewAuthorProps {
  nickname: string
  /** 서버가 달 단계를 싣지 않으면 달 없이 닉네임만 그린다 */
  moon?: string
  memberId?: number
  /** 있으면 닉네임이 프로필을 여는 버튼이 된다. 카드처럼 이미 버튼 안에 있을 때는 주지 않는다 */
  onOpenProfile?: (memberId: number) => void
}

/**
 * 후기의 닉네임과 그 옆의 달. 후기 화면과 근처·전국 목록이 같이 쓴다.
 * 닉네임을 누르면 그 사람의 프로필이 열린다.
 */
export function ReviewAuthor({ nickname, moon, memberId, onOpenProfile }: ReviewAuthorProps) {
  const stage = isMoonStage(moon) ? moon : null
  const body = (
    <>
      <b className="review-name">{nickname}</b>
      {stage ? <MoonBadge stage={stage} /> : null}
    </>
  )
  if (!onOpenProfile || memberId === undefined) return <span className="review-author">{body}</span>
  return (
    <button type="button" className="review-author" onClick={() => onOpenProfile(memberId)}>
      {body}
    </button>
  )
}
