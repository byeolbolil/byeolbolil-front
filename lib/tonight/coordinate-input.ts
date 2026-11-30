/**
 * 검색창에 적거나 붙여 넣은 좌표를 읽는다. 지도 앱과 사진 정보에서 흔히 보는 세 가지 모양을 받는다.
 *
 * - 소수: "35.79, 127.37", "35.79 127.37", "35.79,127.37"
 * - 반구 글자: "N 35.79 E 127.37", "35.79N 127.37E", "북위 35.79 동경 127.37"
 * - 도분초: `35°47'35"N 127°22'46"E`, `35°47.5'N 127°22.8'E`
 *
 * 반구 글자가 없으면 앞이 위도, 뒤가 경도다. 글자가 있으면 그 글자를 따르므로 경도를 먼저 적어도 된다.
 */
import type { Coordinates } from "./settings"

/**
 * 좌표 검색을 받는 범위. 백엔드가 하늘 밝기를 계산해 둔 격자의 범위(stargazer 저장소의
 * `scripts/lightpollution/grid.py` `TARGET_BOUNDS`)와 같다. 그 밖을 고르면 고른 자리 카드에 보여 줄 하늘 밝기가 없다.
 */
export const COORDINATE_AREA = { south: 32.9, north: 38.7, west: 124.5, east: 131.0 } as const

/** 화면에 적는 좌표의 자릿수. 소수 넷째 자리는 약 10m다 */
const SHOWN_DIGITS = 4

type Axis = "lat" | "lon"

interface Part {
  value: number
  /** 반구 글자로 정해진 축. 글자가 없으면 null이다 */
  axis: Axis | null
}

const HEMISPHERE: Record<string, { axis: Axis; sign: 1 | -1 }> = {
  N: { axis: "lat", sign: 1 },
  S: { axis: "lat", sign: -1 },
  E: { axis: "lon", sign: 1 },
  W: { axis: "lon", sign: -1 },
}

const NUMBER = String.raw`\d+(?:\.\d+)?`
/** 도, 분, 초. 분과 초는 기호(' ")가 붙어야 한다. 기호 없이 띄어 쓴 숫자는 두 좌표 사이의 구분과 헷갈린다 */
const ANGLE = String.raw`(-?${NUMBER})(?:\s*(°))?(?:\s*(${NUMBER})\s*'(?:\s*(${NUMBER})\s*")?)?`
const LEADING = new RegExp(String.raw`([NSEW])\s*${ANGLE}`, "y")
const TRAILING = new RegExp(String.raw`${ANGLE}(?:\s*([NSEW]))?`, "y")
const SEPARATOR = /\s*[,;/]\s*|\s+/y

/** 기호와 반구 이름을 한 가지 모양으로 맞춘다 */
function normalize(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[º˚]/g, "°")
    .replace(/[′’‘´`]/g, "'")
    .replace(/[″”“]|''/g, '"')
    .replace(/북위/g, "N")
    .replace(/남위/g, "S")
    .replace(/동경/g, "E")
    .replace(/서경/g, "W")
}

/** 도, 분, 초를 도로 바꾼다. 분이나 초가 있으면 그 앞 자리는 정수여야 하고 60보다 작아야 한다 */
function degrees(deg: string, symbol: string | undefined, min: string | undefined, sec: string | undefined): number | null {
  const negative = deg.startsWith("-")
  const whole = Math.abs(Number(deg))
  if (min === undefined) return negative ? -whole : whole
  if (!symbol || !Number.isInteger(whole)) return null
  const minutes = Number(min)
  if (minutes >= 60 || (sec !== undefined && !Number.isInteger(minutes))) return null
  const seconds = sec === undefined ? 0 : Number(sec)
  if (seconds >= 60) return null
  const value = whole + minutes / 60 + seconds / 3600
  return negative ? -value : value
}

/** `at`에서 좌표 하나를 읽는다. 읽은 값과 다음 위치를 돌려주고, 읽지 못하면 null이다 */
function readPart(text: string, at: number): { part: Part; end: number; symbol: boolean } | null {
  LEADING.lastIndex = at
  const leading = LEADING.exec(text)
  if (leading) {
    const [whole, letter, deg, symbol, min, sec] = leading
    if (deg.startsWith("-")) return null
    const value = degrees(deg, symbol, min, sec)
    if (value === null) return null
    const { axis, sign } = HEMISPHERE[letter]
    return { part: { value: value * sign, axis }, end: at + whole.length, symbol: /[°'"]$/.test(whole) }
  }
  TRAILING.lastIndex = at
  const trailing = TRAILING.exec(text)
  if (!trailing) return null
  const [whole, deg, symbol, min, sec, letter] = trailing
  const value = degrees(deg, symbol, min, sec)
  if (value === null) return null
  if (!letter) return { part: { value, axis: null }, end: at + whole.length, symbol: /[°'"]$/.test(whole) }
  if (deg.startsWith("-")) return null
  const { axis, sign } = HEMISPHERE[letter]
  return { part: { value: value * sign, axis }, end: at + whole.length, symbol: true }
}

/**
 * 좌표로 읽히면 위도와 경도를, 아니면 null을 돌려준다. 위도 ±90, 경도 ±180을 넘거나 같은 축을 두 번 적었으면 null이다.
 * 지원 범위 안인지는 보지 않는다(`inCoordinateArea`).
 */
export function parseCoordinateInput(raw: string): Coordinates | null {
  const text = normalize(raw)
  if (!text || text.length > 60) return null
  const first = readPart(text, 0)
  if (!first) return null
  SEPARATOR.lastIndex = first.end
  const separator = SEPARATOR.exec(text)
  // 구분 없이 붙은 둘은 앞의 것이 기호나 반구 글자로 끝났거나 뒤의 것이 반구 글자로 시작할 때만 받는다.
  // "35.79127.37"을 둘로 나누지 않기 위해서다
  if (!separator && !first.symbol && !/[NSEW]/.test(text[first.end] ?? "")) return null
  const second = readPart(text, separator ? first.end + separator[0].length : first.end)
  if (!second || second.end !== text.length) return null

  let [a, b] = [first.part, second.part]
  if (a.axis && b.axis && a.axis === b.axis) return null
  if (a.axis === "lon" || b.axis === "lat") [a, b] = [b, a]
  const lat = a.value
  const lon = b.value
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  return { lat, lon }
}

/** 좌표 검색을 받는 범위 안인지. 경계는 안으로 친다 */
export function inCoordinateArea(position: Coordinates): boolean {
  return (
    position.lat >= COORDINATE_AREA.south &&
    position.lat <= COORDINATE_AREA.north &&
    position.lon >= COORDINATE_AREA.west &&
    position.lon <= COORDINATE_AREA.east
  )
}

/** 검색창의 입력이 범위 안의 좌표면 그 좌표를, 아니면 null을 돌려준다 */
export function coordinateQuery(raw: string): Coordinates | null {
  const position = parseCoordinateInput(raw)
  return position && inCoordinateArea(position) ? position : null
}

/** 목록에 적는 좌표. "35.7931, 127.3794" */
export function coordinateLabel(position: Coordinates): string {
  return `${position.lat.toFixed(SHOWN_DIGITS)}, ${position.lon.toFixed(SHOWN_DIGITS)}`
}
