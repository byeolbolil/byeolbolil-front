/**
 * 고른 자리보다 어두우면서 차로 닿을 수 있는 가까운 곳(실험 기능).
 *
 * 서버가 OpenStreetMap의 도로에서 찾은 자리라 사람이 가 본 명소가 아니다. 갓길이 있는지, 하늘이 트였는지는 알 수 없어서
 * 자리마다 로드뷰와 길찾기 링크를 함께 둔다.
 */
import { knownSky } from "./clean"
import { joinParts, travelText } from "./place"
import type { Coordinates } from "./settings"
import type { SkyClass } from "./types"

const BASE_PATH = "/api/v1/recommendations"

/** 찾기 모드에서 고를 수 있는 범위(km, 직선거리). 서버는 10~200을 받는다 */
export const DARKER_RADII = [30, 50, 100, 200] as const
/** 처음 찾을 때의 범위. 서버의 기본값과 같다 */
export const DEFAULT_DARKER_RADIUS = 100

export interface DarkerPlace extends Coordinates {
  /** 기준 좌표에서의 직선거리(km) */
  distanceKm: number
  /** 직선거리로 어림한 이동 시간(분) */
  travelMinutes: number
  /** 어느 거리 구간의 답인지(km). 이 거리 안에서 가장 어두운 곳이다 */
  withinKm: number
  skyBrightness?: number
  skyClass?: SkyClass
  skyRank?: number
  parking: boolean
  viewpoint: boolean
  /** 작은 도로가 지나는지. 아니면 큰 도로뿐이라 지나는 차가 잦을 수 있다 */
  smallRoad: boolean
}

export class DarkerError extends Error {
  constructor(
    /** HTTP 상태 코드. 네트워크 오류나 형식 오류는 0이다 */
    readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = "DarkerError"
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)

export function darkerUrl(position: Coordinates, radiusKm: number = DEFAULT_DARKER_RADIUS): string {
  return `${BASE_PATH}/darker?lat=${position.lat.toFixed(5)}&lon=${position.lon.toFixed(5)}&radiusKm=${radiusKm}`
}

/** 공통 응답 봉투에서 찾은 곳을 꺼낸다. 좌표나 거리가 없는 항목은 버린다 */
export function unwrapDarker(body: unknown): DarkerPlace[] {
  if (!isRecord(body) || body.success !== true || !isRecord(body.data) || !Array.isArray(body.data.places)) {
    throw new DarkerError(0, "더 어두운 곳 응답의 형식이 올바르지 않습니다.")
  }
  const places: DarkerPlace[] = []
  for (const item of body.data.places) {
    if (!isRecord(item)) continue
    const { latitude, longitude, distanceKm, travelMinutes, withinKm } = item
    if (!isNumber(latitude) || !isNumber(longitude) || !isNumber(distanceKm) || !isNumber(travelMinutes)) continue
    places.push({
      lat: latitude,
      lon: longitude,
      distanceKm,
      travelMinutes,
      withinKm: isNumber(withinKm) ? withinKm : Math.ceil(distanceKm),
      ...knownSky(item),
      parking: item.parking === true,
      viewpoint: item.viewpoint === true,
      smallRoad: item.smallRoad === true,
    })
  }
  return places
}

/** 한 좌표보다 어두운 가까운 곳을 받는다. 예보를 보지 않는 가벼운 요청이다 */
export async function fetchDarker(position: Coordinates, radiusKm: number, signal?: AbortSignal): Promise<DarkerPlace[]> {
  let response: Response
  try {
    response = await fetch(darkerUrl(position, radiusKm), { headers: { Accept: "application/json" }, signal, cache: "no-store" })
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error
    throw new DarkerError(0, "서버에 연결하지 못했습니다.")
  }
  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    // 본문이 JSON이 아니면 아래에서 상태 코드로만 판단한다
  }
  if (!response.ok) throw new DarkerError(response.status, `요청이 실패했습니다 (${response.status}).`)
  return unwrapDarker(body)
}

/** "차로 약 30분 · 23km". 거리는 10km부터 소수를 뗀다 */
export function darkerDistanceText(place: Pick<DarkerPlace, "distanceKm" | "travelMinutes">): string {
  const km = place.distanceKm >= 10 ? Math.round(place.distanceKm) : Math.round(place.distanceKm * 10) / 10
  return joinParts([travelText({ distanceKm: place.distanceKm, minutes: place.travelMinutes }), `${km}km`])
}

/** 그 자리에 무엇이 있는지. 주차장도 전망대도 없으면 길가라고 적는다 */
export function darkerSiteText(place: Pick<DarkerPlace, "parking" | "viewpoint" | "smallRoad">): string {
  const site = joinParts([place.parking && "주차장", place.viewpoint && "전망대"])
  if (site) return `${site} 있음`
  return place.smallRoad ? "길가" : "큰길가"
}

/** 지도에 고른 자리로 띄울 때의 이름. 좌표뿐인 자리라 거리로 부른다 */
export function darkerName(place: Pick<DarkerPlace, "distanceKm" | "parking" | "viewpoint">): string {
  const km = Math.round(place.distanceKm)
  const site = place.parking ? "주차장" : place.viewpoint ? "전망대" : "길가"
  return `${km}km 거리의 ${site}`
}

/** 주소에 넣는 좌표. 소수 여섯째 자리(약 10cm)까지만 적는다 */
const coordsOf = (position: Coordinates) => `${Number(position.lat.toFixed(6))},${Number(position.lon.toFixed(6))}`

/** 그 자리의 카카오맵 로드뷰. 가까운 촬영 지점이 없으면 카카오맵이 지도만 연다 */
export function roadviewUrl(position: Coordinates): string {
  return `https://map.kakao.com/link/roadview/${coordsOf(position)}`
}

/** 그 자리까지의 카카오맵 길찾기 */
export function routeUrl(name: string, position: Coordinates): string {
  return `https://map.kakao.com/link/to/${encodeURIComponent(name)},${coordsOf(position)}`
}
