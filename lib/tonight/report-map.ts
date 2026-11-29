/**
 * 지도의 후기 레이어. 서버가 후기가 있는 자리와 수를 한 번에 주고(GET /api/v1/reports/map), 멀리서 수로 묶는 것은 여기서 한다
 * (백엔드 docs/API.md "지도의 후기 레이어"). 화면과 상관없는 계산만 둔다.
 */
import type { Coordinates } from "./settings"
import { straightKm } from "./spots"
import { NEARBY_RADIUS_KM, NEARBY_RADIUS_MAX_KM } from "./reports"

/** 정확한 자리가 보이는 후기. 명소마다, 위치를 공개한 좌표마다 하나다 */
export interface ReportPoint {
  spotId: number | null
  spotTitle: string | null
  latitude: number
  longitude: number
  count: number
}

/**
 * 위치를 공개하지 않은 좌표 후기를 지역마다 묶은 것. 서버가 주는 자리는 그 지역 후기들이 든 0.02도 칸 가운데의 평균이라,
 * 후기가 하나면 그 칸(약 2km)이 그대로 드러난다. 지도에는 이 자리 대신 0.1도 칸의 가운데에 올린다(`areaCellCenter`)
 */
export interface ReportArea {
  areaName: string | null
  latitude: number
  longitude: number
  count: number
}

export interface ReportMap {
  points: ReportPoint[]
  areas: ReportArea[]
}

/** 지도에 올리는 자리 하나. 지역 묶음(`area`)은 정확한 자리가 아니다 */
export interface ReportSpot extends Coordinates {
  kind: "point" | "area"
  count: number
  /** 명소 이름이나 지역 이름. 위치를 공개한 좌표 후기는 이름이 없다 */
  name: string | null
  spotId: number | null
}

/** 화면에서 가까운 자리끼리 묶은 것. 자리는 후기 수로 무게를 둔 가운데다 */
export interface ReportCluster extends Coordinates {
  count: number
  members: ReportSpot[]
}

/** 후기 화면을 열 곳. 명소 하나면 그 명소의 후기와 근처 후기를 나눠 보고, 아니면 그 자리의 근처 후기를 본다 */
export interface ReviewsTarget extends Coordinates {
  name: string
  spotId?: number
  radiusKm?: number
}

/** 표식끼리 이보다 가까우면(화면의 px) 하나로 묶는다. 카메라 표식 두 개가 겹치지 않을 만큼이다 */
export const CLUSTER_PX = 56

/** 응답 본문에서 지도 레이어를 꺼낸다. 이 API는 공통 봉투 없이 올 수도 있어 둘 다 받는다. 모양이 다르면 null */
export function unwrapReportMap(body: unknown): ReportMap | null {
  const outer = body as { data?: unknown; points?: unknown } | null
  const data = (outer && "points" in outer ? outer : outer?.data) as Partial<ReportMap> | undefined
  if (!data || !Array.isArray(data.points) || !Array.isArray(data.areas)) return null
  return data as ReportMap
}

export function reportSpotsOf(map: ReportMap): ReportSpot[] {
  return [
    ...map.points.map((point) => ({
      kind: "point" as const,
      lat: point.latitude,
      lon: point.longitude,
      count: point.count,
      name: point.spotTitle,
      spotId: point.spotId,
    })),
    ...map.areas.map((area) => ({
      kind: "area" as const,
      ...areaCellCenter({ lat: area.latitude, lon: area.longitude }),
      count: area.count,
      name: area.areaName,
      spotId: null,
    })),
  ]
}

/** 서버가 위치를 밝히지 않은 후기를 지역 이름과 함께 묶는 칸(도). 백엔드 `ReportDomainService.AREA_GROUP_DEGREES` */
export const AREA_CELL_DEGREES = 0.1

/** 서버가 위치를 밝히지 않은 후기의 자리로 삼는 칸(도). 백엔드 `ReportLocation.HIDDEN_CELL_DEGREES` */
const HIDDEN_CELL_DEGREES = 0.02

/**
 * 지역 묶음의 자리를 그 자리가 든 0.1도 칸의 가운데로 옮긴다. 서버는 0.1도 칸과 지역 이름이 같은 후기를 한 묶음으로 두므로
 * 묶음의 평균은 늘 그 칸 안에 있고, 칸의 경계에서 0.01도 넘게 떨어져 있다. 그래서 칸을 고르는 데 헷갈림이 없다.
 * 지도가 보여 주는 정밀도를 묶는 단위(약 11km)와 맞추려는 것이다(docs/decisions.md 2026-11-29 "근처 후기와 좌표 후기 화면")
 */
export function areaCellCenter(position: Coordinates): Coordinates {
  const center = (degrees: number) => (Math.floor(degrees / AREA_CELL_DEGREES + 1e-9) + 0.5) * AREA_CELL_DEGREES
  return { lat: Number(center(position.lat).toFixed(4)), lon: Number(center(position.lon).toFixed(4)) }
}

/**
 * 0.1도 칸 가운데에 올린 지역 묶음에서 그 묶음의 후기가 있을 수 있는 가장 먼 거리(km). 서버는 후기를 0.02도 칸의 가운데로
 * 보고 거리를 재고, 그 가운데는 0.1도 칸의 가장자리에서 0.01도 안쪽에 있으므로 가로세로 0.04도씩 떨어진 모퉁이까지다.
 * 북위 37도에서 5.7km쯤이다
 */
function areaSpreadKm(at: Coordinates): number {
  const reach = AREA_CELL_DEGREES / 2 - HIDDEN_CELL_DEGREES / 2
  return straightKm(at, { lat: at.lat + reach, lon: at.lon + reach })
}

/** 웹 메르카토르에서 그 줌의 화면 좌표(px). MapLibre의 타일 한 장은 512px이다 */
export function worldPixel(position: Coordinates, zoom: number): { x: number; y: number } {
  const size = 512 * 2 ** zoom
  const lat = Math.max(-85, Math.min(85, position.lat))
  const sin = Math.sin((lat * Math.PI) / 180)
  return {
    x: ((position.lon + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  }
}

/**
 * 화면에서 `px`보다 가까운 자리끼리 묶는다. 후기가 많은 자리부터 묶음의 씨앗이 되어, 수가 많은 곳 둘레로 모인다.
 * 지역 묶음과 정확한 자리도 함께 묶는다. 멀리서는 둘을 가를 수 없을 만큼 가까이 붙기 때문이다.
 */
export function clusterReportSpots(spots: readonly ReportSpot[], zoom: number, px = CLUSTER_PX): ReportCluster[] {
  const ordered = [...spots].sort((a, b) => b.count - a.count || a.lat - b.lat || a.lon - b.lon)
  const groups: Array<{ seed: { x: number; y: number }; members: ReportSpot[] }> = []
  for (const spot of ordered) {
    const at = worldPixel(spot, zoom)
    const group = groups.find((candidate) => Math.hypot(candidate.seed.x - at.x, candidate.seed.y - at.y) < px)
    if (group) group.members.push(spot)
    else groups.push({ seed: at, members: [spot] })
  }
  return groups.map(({ members }) => {
    const count = members.reduce((sum, member) => sum + member.count, 0)
    const lat = members.reduce((sum, member) => sum + member.lat * member.count, 0) / count
    const lon = members.reduce((sum, member) => sum + member.lon * member.count, 0) / count
    return { lat, lon, count, members }
  })
}

/** 묶음이 모두 지역 묶음인지. 정확한 자리가 아니라는 것을 표식 모양으로 알린다 */
export function isApproximate(cluster: ReportCluster): boolean {
  return cluster.members.every((member) => member.kind === "area")
}

/**
 * 묶음을 눌렀을 때 열 후기 화면. 명소 하나면 그 명소로, 그 밖에는 묶음의 가운데에서 묶음이 다 들어오는 반경으로 연다.
 * 반경이 서버의 한도(30km)를 넘을 만큼 퍼져 있으면 null이다. 그때는 지도를 당겨 묶음을 푼다.
 */
export function clusterTarget(cluster: ReportCluster): ReviewsTarget | null {
  if (cluster.members.length === 1) {
    const [only] = cluster.members
    if (only.kind === "point" && only.spotId !== null) {
      return { lat: only.lat, lon: only.lon, spotId: only.spotId, name: only.name ?? "후기가 있는 곳" }
    }
  }
  const reach = Math.max(
    ...cluster.members.map((member) => straightKm(cluster, member) + (member.kind === "area" ? areaSpreadKm(member) : 0)),
  )
  if (reach > NEARBY_RADIUS_MAX_KM) return null
  const named = [...cluster.members].sort((a, b) => b.count - a.count).find((member) => member.name)
  return {
    lat: cluster.lat,
    lon: cluster.lon,
    name: named?.name ? `${named.name} 근처` : "후기가 있는 곳",
    radiusKm: Math.max(NEARBY_RADIUS_KM, Math.min(NEARBY_RADIUS_MAX_KM, Math.ceil(reach))),
  }
}
