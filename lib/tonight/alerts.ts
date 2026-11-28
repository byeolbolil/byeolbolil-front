/**
 * 좋은 밤 알림 설정(백엔드 저장소 docs/API.md "좋은 밤 알림"). 서버는 저장한 맑은 시간 기준과 선호 시각으로 등급을 매기므로
 * 화면 설정과 같은 값을 보낸다. 그래야 알림과 화면이 다른 말을 하지 않는다.
 */
import { PREFER_ALL_NIGHT, type Settings } from "./settings"

/** 이 등급 이상인 밤만 알린다 */
export type AlertLevel = "GOOD" | "STRONG"

export const ALERT_LEVEL_OPTIONS: ReadonlyArray<{ value: AlertLevel; label: string }> = [
  { value: "GOOD", label: "좋은 밤부터" },
  { value: "STRONG", label: "아주 좋은 밤만" },
]

export interface AlertSettings {
  enabled: boolean
  minLevel: AlertLevel
  minClearHours: number
  preferBefore: string
  /** 이 계정에 등록된 기기 수 */
  devices: number
}

export interface AlertSettingsBody {
  enabled: boolean
  minLevel: AlertLevel
  minClearHours: number
  preferBefore: string
}

/** 화면 설정을 알림 설정의 본문으로 옮긴다. "밤새"는 밤 추천 쿼리와 같은 값으로 보낸다 */
export function alertSettingsBody(
  settings: Pick<Settings, "minClearHours" | "preferBefore">,
  enabled: boolean,
  minLevel: AlertLevel,
): AlertSettingsBody {
  return {
    enabled,
    minLevel,
    minClearHours: settings.minClearHours,
    preferBefore: settings.preferBefore === "all" ? PREFER_ALL_NIGHT : settings.preferBefore,
  }
}

/** 서버에 저장된 기준이 화면 설정과 다른지. 다르면 다시 보낸다 */
export function alertCriteriaDiffer(saved: Pick<AlertSettings, "minClearHours" | "preferBefore">, settings: Pick<Settings, "minClearHours" | "preferBefore">): boolean {
  const body = alertSettingsBody(settings, true, "GOOD")
  return saved.minClearHours !== body.minClearHours || saved.preferBefore !== body.preferBefore
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

/** 응답의 `data`를 믿지 않고 걸러 읽는다 */
export function unwrapAlertSettings(body: unknown): AlertSettings | null {
  const data = isRecord(body) ? body.data : null
  if (!isRecord(data) || typeof data.enabled !== "boolean") return null
  return {
    enabled: data.enabled,
    minLevel: data.minLevel === "STRONG" ? "STRONG" : "GOOD",
    minClearHours: typeof data.minClearHours === "number" ? data.minClearHours : 3,
    preferBefore: typeof data.preferBefore === "string" ? data.preferBefore : "02:00",
    devices: typeof data.devices === "number" ? data.devices : 0,
  }
}

/**
 * 켜기를 눌렀는데 켜지 못한 까닭. 시트의 알림 칸 아래에 한 줄로 알린다.
 * `install`은 아이폰 사파리처럼 홈 화면에 추가해야 푸시가 되는 환경이다.
 */
export type AlertNotice = "install" | "unsupported" | "denied" | "no-places" | "failed"

export const ALERT_NOTICE_TEXT: Record<AlertNotice, string> = {
  install: "아이폰과 아이패드는 홈 화면에 추가한 앱에서 알림을 받아요. 사파리의 공유 버튼에서 '홈 화면에 추가'를 누른 뒤 그 앱에서 켜 주세요.",
  unsupported: "이 브라우저는 알림을 받을 수 없어요.",
  denied: "알림이 차단되어 있어요. 브라우저 설정에서 이 사이트의 알림을 허용해 주세요.",
  "no-places": "먼저 장소를 북마크해 주세요. 북마크한 곳에 좋은 밤이 오면 알려 드려요.",
  failed: "알림을 켜지 못했어요. 잠시 뒤에 다시 시도해 주세요.",
}
