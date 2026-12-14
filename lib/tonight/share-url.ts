/**
 * 장소와 밤을 여는 주소. 명소는 `/s/{명소 ID}/{날짜}`, 그 밖의 자리는 `/at/{위도},{경도}/{날짜}`이고 날짜가 없으면 오늘 밤이다.
 *
 * 주소창은 장소 화면이 보여 주는 장소와 밤을 따라 바뀌고, 첫 화면(오늘 밤의 1위)은 `/`다. 기록을 쌓지 않고 지금 칸의
 * 주소만 바꾼다(백엔드 docs/decisions.md 2026-12-01 "주소창이 보고 있는 장소와 밤을 따라간다"). 날짜를 물음표 뒤가 아니라 경로에 두는 것은 Next.js의
 * `opengraph-image`가 경로의 값만 받기 때문이다.
 */
import { addDays } from "./time"
import type { NightPlace } from "./types"

/** 주소로 들어와 처음 열 장소와 밤. `date`가 null이면 오늘 밤이다 */
export type Entry =
  | { kind: "spot"; spotId: number; date: string | null }
  | { kind: "at"; lat: number; lon: number; date: string | null }

/** 주소에 적는 좌표의 자릿수. 소수 넷째 자리는 약 10m다 */
const COORDINATE_DIGITS = 4

/** 명소 ID. 1 이상의 정수만 받는다 */
export function parseSpotId(raw: string): number | null {
  if (!/^[1-9]\d{0,9}$/.test(raw)) return null
  const id = Number(raw)
  return Number.isSafeInteger(id) ? id : null
}

/** "37.6263,128.7394" 모양의 좌표. 넷째 자리 너머는 버리고, 범위 밖이거나 모양이 다르면 null이다 */
export function parseCoords(raw: string): { lat: number; lon: number } | null {
  let text: string
  try {
    text = decodeURIComponent(raw)
  } catch {
    return null
  }
  const match = /^(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(text.trim())
  if (!match) return null
  const lat = roundCoordinate(Number(match[1]))
  const lon = roundCoordinate(Number(match[2]))
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  return { lat, lon }
}

/** yyyy-MM-dd이고 달력에 있는 날짜만 받는다 */
export function parseDate(raw: string | undefined): string | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
  return addDays(raw, 0) === raw ? raw : null
}

export function spotEntry(spotId: string, date?: string): Entry | null {
  const id = parseSpotId(spotId)
  return id === null ? null : { kind: "spot", spotId: id, date: parseDate(date) }
}

export function coordsEntry(coords: string, date?: string): Entry | null {
  const position = parseCoords(coords)
  return position === null ? null : { kind: "at", ...position, date: parseDate(date) }
}

function roundCoordinate(value: number): number {
  const factor = 10 ** COORDINATE_DIGITS
  return Math.round(value * factor) / factor
}

/** 좌표를 주소에 적는 모양. 끝의 0은 떼어 "128.51"처럼 적는다 */
function coordinateText(value: number): string {
  return String(roundCoordinate(value))
}

export function spotPath(spotId: number, date: string | null): string {
  return date ? `/s/${spotId}/${date}` : `/s/${spotId}`
}

export function coordsPath(position: { lat: number; lon: number }, date: string | null): string {
  const base = `/at/${coordinateText(position.lat)},${coordinateText(position.lon)}`
  return date ? `${base}/${date}` : base
}

/** 장소 화면에서 공유하는 주소의 경로. 명소이거나 명소를 저장한 북마크면 명소로, 그 밖의 자리는 좌표로 적는다 */
export function sharePath(place: Pick<NightPlace, "spotId" | "latitude" | "longitude">, date: string): string {
  return place.spotId !== undefined ? spotPath(place.spotId, date) : coordsPath({ lat: place.latitude, lon: place.longitude }, date)
}

/**
 * 공유 버튼이 넘기는 주소. 받은 사람이 이 주소로 들어온 방문을 공유로 셀 수 있게 `?ref=share`를 붙인다(`visit-ref.ts`).
 * 주소의 뜻(장소와 밤)은 경로에만 있어서 `ref`가 붙어도 들어오는 화면과 미리보기 카드, 대표 주소는 같다.
 */
export function shareLink(origin: string, place: Pick<NightPlace, "spotId" | "latitude" | "longitude">, date: string): string {
  return `${origin}${sharePath(place, date)}?ref=share`
}
