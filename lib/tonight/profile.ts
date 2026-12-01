/**
 * 회원의 달과 프로필. 다녀온 밤이 쌓일수록 달이 차오르고, 닉네임을 누르면 그 사람의 후기를 본다.
 * 단계의 기준(1, 5, 15, 30밤)은 서버가 정한다(백엔드 저장소 docs/API.md "회원의 프로필"). 여기는 그 단계를 그리고 말로 옮기기만 한다.
 */
import type { SpotReport } from "./reports"

export type MoonStage = "NEW" | "CRESCENT" | "HALF" | "GIBBOUS" | "FULL"

/**
 * 단계마다 그리는 모양. 달빛 달력과 같은 방식(`moonLitPath`)으로 밝은 면의 비율만 정한다.
 * 비율은 단계가 한눈에 갈리도록 고른 그림의 값이고 천문 값이 아니다.
 */
export const MOON_SHAPES: Record<MoonStage, { fraction: number }> = {
  NEW: { fraction: 0 },
  CRESCENT: { fraction: 0.22 },
  HALF: { fraction: 0.5 },
  GIBBOUS: { fraction: 0.78 },
  FULL: { fraction: 1 },
}

const STAGES = Object.keys(MOON_SHAPES) as MoonStage[]

/** 서버가 모르는 단계를 보내도 화면이 깨지지 않게 가른다 */
export function isMoonStage(value: unknown): value is MoonStage {
  return typeof value === "string" && (STAGES as string[]).includes(value)
}

/** 단계가 말하는 다녀온 밤의 범위. 목록에는 단계만 오므로 몇 밤인지는 범위로 적는다 */
const RANGES: Record<MoonStage, string> = {
  NEW: "0",
  CRESCENT: "1~4",
  HALF: "5~14",
  GIBBOUS: "15~29",
  FULL: "30 이상",
}

/** 툴팁과 aria-label에 쓰는 말. 몇 밤인지 알면(프로필) 그 수를, 모르면 단계의 범위를 적는다 */
export function moonLabel(stage: MoonStage, nights?: number): string {
  if (nights !== undefined) return `다녀온 밤 ${nights}`
  return stage === "NEW" ? "아직 다녀온 밤이 없어요" : `다녀온 밤 ${RANGES[stage]}`
}

export interface MemberProfile {
  memberId: number
  nickname: string
  moon: MoonStage
  nights: number
  photos: number
  page: number
  size: number
  hasNext: boolean
  reports: SpotReport[]
}

/** 응답 본문에서 `data`를 꺼낸다. 모양이 다르면 null */
export function unwrapProfile(body: unknown): MemberProfile | null {
  const data = (body as { data?: unknown } | null)?.data as Partial<MemberProfile> | undefined
  if (
    !data ||
    typeof data.memberId !== "number" ||
    typeof data.nickname !== "string" ||
    typeof data.nights !== "number" ||
    !Array.isArray(data.reports)
  ) {
    return null
  }
  return {
    ...(data as MemberProfile),
    moon: isMoonStage(data.moon) ? data.moon : "NEW",
    photos: typeof data.photos === "number" ? data.photos : 0,
    hasNext: data.hasNext === true,
    page: typeof data.page === "number" ? data.page : 0,
  }
}

/** 다음 쪽을 이어 붙인다. 쪽 사이에 후기가 새로 생겨 밀려도 같은 후기가 두 번 나오지 않게 한다 */
export function appendReports(current: readonly SpotReport[], next: readonly SpotReport[]): SpotReport[] {
  const seen = new Set(current.map((report) => report.reportId))
  return [...current, ...next.filter((report) => !seen.has(report.reportId))]
}
