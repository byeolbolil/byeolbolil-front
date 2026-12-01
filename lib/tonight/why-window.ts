import { clearRuns, windowIndexRange } from "./hours"
import { hourOf, koreanClock, koreanHour, windowText } from "./time"
import type { NightHour, NightPlace } from "./types"

/** 도움말 그림 속 사람이 하는 일. 해 질 녘엔 삼각대를 펴고, 맑기를 기다리고, 구름을 확인하고, 추천 시간엔 하늘을 가리킨다 */
export type WhyPose = "setup" | "wait" | "phone" | "look"

export interface WhyStep {
  key: "dark" | "cloud" | "moon" | "best"
  /** 이 단계가 끝날 때 시간 막대 위의 위치. 칸 번호 단위이고, 정수가 그 칸의 시작이다 */
  to: number
  text: string
  note: string
}

export interface WhyStory {
  steps: WhyStep[]
  /** 추천 시간의 칸 범위 [첫 칸, 마지막 칸] */
  best: [number, number]
}

/**
 * 정책: 보름 대비 밝기가 이 값 이상이면 달빛이 방해된다고 말한다. 서버 NightAssessmentEngine.BRIGHT_MOON_MIN과 같은 값이고,
 * 근거 자료가 없는 경계다(docs/SCORING.md).
 */
const BRIGHT_MOON = 0.25

/** 받침이 있으면 "이", 없으면 "가". 시각 문구는 "시"나 "자정"으로 끝난다 */
function subject(word: string): string {
  const last = word.charCodeAt(word.length - 1)
  const hasFinal = last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 !== 0
  return `${word}${hasFinal ? "이" : "가"}`
}

/** "~예요"와 "~이에요" */
export function copula(word: string): string {
  const last = word.charCodeAt(word.length - 1)
  const hasFinal = last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 !== 0
  return `${word}${hasFinal ? "이에요" : "예요"}`
}

const atHour = (hour: NightHour) => koreanHour(hourOf(hour.time))

/** 달이 어두운 시간 안에서 지거나 뜨는 칸. 달이 지면 처음으로 달이 없는 칸, 뜨면 처음으로 달이 있는 칸이다 */
function moonTurn(hours: readonly NightHour[], dark: number[]): { kind: "sets" | "rises" | "up"; index: number } | null {
  const up = dark.filter((index) => hours[index].moonUp)
  if (up.length === 0) return null
  if (up.length === dark.length) return { kind: "up", index: dark[0] }
  if (hours[dark[0]].moonUp) return { kind: "sets", index: dark.find((index) => !hours[index].moonUp) ?? dark[0] }
  return { kind: "rises", index: up[0] }
}

/**
 * 추천 시간을 고른 까닭을 단계로 나눈다. 서버의 규칙을 그대로 따른다: 해가 지고 충분히 어두운 시간 가운데 구름이 30% 이하인 칸이
 * 이어진 구간들 중, 칸 점수의 합이 가장 큰 구간이 추천 시간이다. 달은 칸을 빼지 않고 점수만 깎는다.
 * 추천 시간이 없으면 `null`이다. 달이 어두운 시간 내내 없으면 달 단계를 건너뛴다.
 */
export function whyStory(place: Pick<NightPlace, "hours" | "bestWindow" | "moon" | "moonBrightness">): WhyStory | null {
  const { hours, bestWindow } = place
  const best = windowIndexRange(hours, bestWindow)
  if (!bestWindow || !best) return null
  const dark = hours.flatMap((hour, index) => (hour.dark ? [index] : []))
  if (dark.length === 0) return null
  const steps: WhyStep[] = []

  const darkFrom = dark[0]
  steps.push({
    key: "dark",
    to: darkFrom,
    // 밤의 첫 칸부터 어두우면(오늘 밤을 한밤중에 연 경우) 언제 어두워졌는지는 말하지 않는다
    text: darkFrom === 0 ? `${atHour(hours[0])}에는 이미 하늘이 충분히 어두워요.` : `${atHour(hours[darkFrom])}부터 하늘이 충분히 어두워져요.`,
    note: "해가 진 뒤 태양이 지평선 아래 12°까지 내려가야 별이 잘 보여요.",
  })

  const cloudy = dark.filter((index) => !hours[index].clear).length
  steps.push({
    key: "cloud",
    to: Math.max(darkFrom, best[0]),
    text: cloudy === 0 ? "어두운 시간 내내 구름이 적어요." : "구름이 30%를 넘는 시간은 별이 가려서 빼요.",
    note: cloudy === 0 ? "구름이 30% 이하인 시간을 맑다고 봐요." : `어두운 ${dark.length}시간 중 ${cloudy}시간이 그래요.`,
  })

  const turn = moonTurn(hours, dark)
  if (turn) {
    const bright = place.moonBrightness >= BRIGHT_MOON
    const clock = (iso: string | undefined) => (iso ? koreanClock(iso.slice(11, 16)) : atHour(hours[turn.index]))
    const text =
      turn.kind === "sets"
        ? `${clock(place.moon?.set)}에 달이 져요.`
        : turn.kind === "rises"
          ? `${clock(place.moon?.rise)}에 달이 떠요.`
          : "달이 밤새 떠 있어요."
    steps.push({
      key: "moon",
      to: Math.max(steps[steps.length - 1].to, turn.kind === "up" ? 0 : turn.index),
      text,
      note: bright
        ? "달빛이 희미한 별을 가려서, 달이 떠 있는 시간은 점수를 낮게 쳐요."
        : "오늘 달은 어두워서 별을 보는 데 크게 방해되지 않아요.",
    })
  }

  const runs = clearRuns(hours).length
  const range = windowText(bestWindow)
  steps.push({
    key: "best",
    to: best[1] + 1,
    text: `어둡고 맑은 ${subject(range)} 추천 시간이에요.`,
    note: runs > 1 ? `맑은 구간 ${runs}개 가운데 점수가 가장 높은 곳이에요.` : `${bestWindow.hours}시간 동안 이어져요.`,
  })
  return { steps, best }
}

/**
 * 막대 위 `position`에서 사람이 하는 일. 단계가 멈추는 칸의 경계에서는 그 단계의 모습이 보이도록 바로 앞 칸을 본다.
 */
export function poseAt(hours: readonly NightHour[], best: [number, number], position: number): WhyPose {
  if (hours.length === 0) return "wait"
  const index = Math.min(hours.length - 1, Math.max(0, Math.floor(position - 0.02)))
  const hour = hours[index]
  if (!hour.dark) return "setup"
  if (index >= best[0] && index <= best[1]) return "look"
  if (!hour.clear) return "phone"
  return "wait"
}
