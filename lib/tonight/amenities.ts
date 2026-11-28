/**
 * 명소의 편의 정보. 화장실, 주차, 밤샘 가운데 서버가 확인한 것만 온다(백엔드 docs/API.md "관측지"의 `amenities`).
 * 확인하지 못한 항목은 키가 없고, 화면은 있는 줄만 그린다. 셋 다 없으면 객체째 없다.
 */
export type RestroomStatus = "AVAILABLE" | "LOCKED_AT_NIGHT" | "NONE"
export type OvernightPolicy = "CAR_CAMPING_OK" | "NO_CAMPING_COOKING"

export interface PlaceAmenities {
  restroom?: RestroomStatus
  /** 주차 규모와 요금을 적은 짧은 글 */
  parking?: string
  overnight?: OvernightPolicy
  /** 세 항목을 마지막으로 확인한 날(yyyy-MM-dd) */
  checkedOn?: string
}

export interface AmenityLine {
  label: string
  text: string
}

const RESTROOM_TEXT: Record<RestroomStatus, string> = {
  AVAILABLE: "있어요",
  LOCKED_AT_NIGHT: "밤에는 잠겨요",
  NONE: "없어요",
}

const OVERNIGHT_TEXT: Record<OvernightPolicy, string> = {
  CAR_CAMPING_OK: "차박할 수 있어요",
  NO_CAMPING_COOKING: "야영과 취사는 안 돼요",
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

/**
 * 응답에서 온 편의 정보 가운데 아는 값만 남긴다. 모르는 값(서버가 새 값을 더한 경우)과 빈 글은 버리고,
 * 남은 것이 하나도 없으면 undefined다.
 */
export function safeAmenities(value: unknown): PlaceAmenities | undefined {
  if (!isRecord(value)) return undefined
  const amenities: PlaceAmenities = {}
  if (typeof value.restroom === "string" && value.restroom in RESTROOM_TEXT) {
    amenities.restroom = value.restroom as RestroomStatus
  }
  if (typeof value.parking === "string" && value.parking.trim()) {
    amenities.parking = value.parking.trim()
  }
  if (typeof value.overnight === "string" && value.overnight in OVERNIGHT_TEXT) {
    amenities.overnight = value.overnight as OvernightPolicy
  }
  if (!amenities.restroom && !amenities.parking && !amenities.overnight) return undefined
  if (typeof value.checkedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.checkedOn)) {
    amenities.checkedOn = value.checkedOn
  }
  return amenities
}

/** 화면에 그릴 줄. 화장실, 주차, 밤샘 순서이고 확인하지 못한 항목은 줄이 없다 */
export function amenityLines(amenities: PlaceAmenities): AmenityLine[] {
  const lines: AmenityLine[] = []
  if (amenities.restroom) lines.push({ label: "화장실", text: RESTROOM_TEXT[amenities.restroom] })
  if (amenities.parking) lines.push({ label: "주차", text: amenities.parking })
  if (amenities.overnight) lines.push({ label: "밤샘", text: OVERNIGHT_TEXT[amenities.overnight] })
  return lines
}

/** "2026-11-26" -> "2026.11.26 확인". 형식이 맞지 않으면 null */
export function checkedOnText(checkedOn: string | undefined): string | null {
  if (!checkedOn) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(checkedOn)
  return match ? `${match[1]}.${match[2]}.${match[3]} 확인` : null
}
