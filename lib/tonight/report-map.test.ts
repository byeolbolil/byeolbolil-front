import { describe, expect, it } from "vitest"
import {
  clusterReportSpots,
  clusterTarget,
  isApproximate,
  reportSpotsOf,
  unwrapReportMap,
  worldPixel,
  type ReportMap,
  type ReportSpot,
} from "./report-map"
import { gpsFromExif } from "./media"
import {
  appendPage,
  canShowOnMap,
  hasHiddenMedia,
  reportFailureText,
  reportPlaceLine,
  reportPlaceName,
  unwrapNearby,
  unwrapRecent,
  type PlacedReport,
} from "./reports"

const MAP: ReportMap = {
  points: [
    { spotId: 1, spotTitle: "강릉 안반데기", latitude: 37.62633, longitude: 128.73942, count: 2 },
    { spotId: null, spotTitle: null, latitude: 37.645, longitude: 128.73942, count: 1 },
  ],
  areas: [{ areaName: "강릉시 왕산면", latitude: 37.57, longitude: 128.62, count: 2 }],
}

const spot = (lat: number, lon: number, count = 1, extra: Partial<ReportSpot> = {}): ReportSpot => ({
  kind: "point",
  lat,
  lon,
  count,
  name: null,
  spotId: null,
  ...extra,
})

describe("지도의 후기 레이어", () => {
  it("공통 봉투가 있어도 없어도 꺼낸다", () => {
    expect(unwrapReportMap(MAP)).toEqual(MAP)
    expect(unwrapReportMap({ success: true, data: MAP })).toEqual(MAP)
    expect(unwrapReportMap({ data: { points: [] } })).toBeNull()
  })

  it("정확한 자리와 지역 묶음을 한 목록으로 바꾼다", () => {
    const spots = reportSpotsOf(MAP)
    expect(spots).toHaveLength(3)
    expect(spots[0]).toMatchObject({ kind: "point", name: "강릉 안반데기", spotId: 1, count: 2 })
    expect(spots[2]).toMatchObject({ kind: "area", name: "강릉시 왕산면", spotId: null })
  })

  it("줌이 하나 오르면 화면 좌표가 두 배가 된다", () => {
    const a = worldPixel({ lat: 37.5, lon: 127 }, 7)
    const b = worldPixel({ lat: 37.5, lon: 127 }, 8)
    expect(b.x).toBeCloseTo(a.x * 2, 6)
    expect(b.y).toBeCloseTo(a.y * 2, 6)
  })

  it("멀리서는 가까운 자리끼리 묶고, 당기면 푼다", () => {
    const spots = reportSpotsOf(MAP)
    const far = clusterReportSpots(spots, 6)
    expect(far).toHaveLength(1)
    expect(far[0].count).toBe(5)
    const near = clusterReportSpots(spots, 12)
    expect(near).toHaveLength(3)
  })

  it("묶음의 자리는 후기 수로 무게를 둔 가운데다", () => {
    const [cluster] = clusterReportSpots([spot(37, 127, 3), spot(37.01, 127, 1)], 6)
    expect(cluster.lat).toBeCloseTo(37.0025, 6)
  })

  it("후기가 많은 자리가 묶음의 씨앗이 된다", () => {
    // 가운데 자리와는 둘 다 가깝지만 서로는 먼 두 자리. 수가 많은 가운데가 씨앗이면 셋이 한 묶음이다
    const zoom = 8
    const px = 40
    const step = (px * 0.8 * 360) / (512 * 2 ** zoom)
    const clusters = clusterReportSpots([spot(37, 127 - step), spot(37, 127, 5), spot(37, 127 + step)], zoom, px)
    expect(clusters).toHaveLength(1)
  })

  it("모두 지역 묶음일 때만 정확한 자리가 아닌 것으로 본다", () => {
    const area = { ...spot(37, 127), kind: "area" as const }
    expect(isApproximate({ lat: 37, lon: 127, count: 1, members: [area] })).toBe(true)
    expect(isApproximate({ lat: 37, lon: 127, count: 2, members: [area, spot(37, 127)] })).toBe(false)
  })

  it("명소 하나를 누르면 그 명소의 후기 화면을 연다", () => {
    const target = clusterTarget({ lat: 37.6, lon: 128.7, count: 2, members: [spot(37.6, 128.7, 2, { spotId: 1, name: "강릉 안반데기" })] })
    expect(target).toEqual({ lat: 37.6, lon: 128.7, spotId: 1, name: "강릉 안반데기" })
  })

  it("좌표 후기와 지역 묶음은 묶음이 다 들어오는 반경으로 연다", () => {
    expect(clusterTarget({ lat: 37, lon: 127, count: 1, members: [spot(37, 127)] })).toMatchObject({ radiusKm: 5, name: "후기가 있는 곳" })
    const area = { ...spot(37, 127, 2, { name: "강릉시 왕산면" }), kind: "area" as const }
    // 지역 묶음은 0.1도 칸 안 어디든 있을 수 있어 반 칸쯤을 더 본다
    expect(clusterTarget({ lat: 37, lon: 127, count: 2, members: [area] })).toMatchObject({ radiusKm: 6, name: "강릉시 왕산면 근처" })
    const wide = clusterTarget({ lat: 37, lon: 127, count: 2, members: [spot(37, 127), spot(37.1, 127)] })
    expect(wide?.radiusKm).toBe(12)
  })

  it("30km보다 넓게 퍼진 묶음은 열지 않고 지도를 당긴다", () => {
    expect(clusterTarget({ lat: 37, lon: 127, count: 2, members: [spot(37, 127), spot(37.5, 127)] })).toBeNull()
  })
})

const placed = (extra: Partial<PlacedReport> = {}): PlacedReport => ({
  reportId: 1,
  nightDate: "2026-11-27",
  createdAt: "2026-11-28T12:00:00Z",
  nickname: "별지기",
  outcome: "CLEAR",
  conditions: [],
  text: null,
  media: [],
  spotId: null,
  spotTitle: null,
  areaName: "강릉시 왕산면",
  locationPublic: false,
  latitude: null,
  longitude: null,
  distanceKm: 3,
  mine: false,
  ...extra,
})

describe("자리가 있는 후기", () => {
  it("명소 이름, 지역 이름 순으로 부르고 근처 후기에는 대략의 거리를 붙인다", () => {
    expect(reportPlaceLine(placed())).toBe("강릉시 왕산면 · 약 3km")
    expect(reportPlaceLine(placed({ spotTitle: "강릉 안반데기", areaName: null, distanceKm: null }))).toBe("강릉 안반데기")
    expect(reportPlaceName(placed({ areaName: null }))).toBe("이름 모를 곳")
  })

  it("좌표가 온 후기만 지도에서 보여 준다", () => {
    expect(canShowOnMap(placed())).toBe(false)
    expect(canShowOnMap(placed({ latitude: 37.6, longitude: 128.7 }))).toBe(true)
  })

  it("가려진 사진이 붙었는지 본다", () => {
    expect(hasHiddenMedia(null)).toBe(false)
    expect(hasHiddenMedia({ media: [{ hidden: false }, { hidden: true }] })).toBe(true)
  })

  it("고칠 수 있는 까닭만 따로 알린다", () => {
    expect(reportFailureText(429, "좌표 후기는 하루 10개까지 남길 수 있습니다.")).toBe("좌표 후기는 하루 10개까지 남길 수 있어요.")
    expect(reportFailureText(400, "지금은 한국 안의 위치만 볼 수 있습니다.")).toBe("한국 안에서만 후기를 남길 수 있어요.")
    expect(reportFailureText(400, "유효성 검사에 실패하였습니다.")).toBeNull()
    expect(reportFailureText(500, "")).toBeNull()
  })

  it("근처와 전국 응답을 꺼낸다", () => {
    expect(unwrapNearby({ data: { here: [], nearby: [placed()], page: 0, hasNext: false } })?.nearby).toHaveLength(1)
    expect(unwrapNearby({ data: { nearby: [] } })).toBeNull()
    expect(unwrapRecent({ data: { reports: [], page: 0, hasNext: false } })?.reports).toEqual([])
    expect(unwrapRecent({ data: {} })).toBeNull()
  })

  it("다음 쪽을 이을 때 앞 쪽과 겹친 후기는 한 번만 둔다", () => {
    const shown = [placed({ reportId: 3 }), placed({ reportId: 2 })]
    expect(appendPage(shown, [placed({ reportId: 2 }), placed({ reportId: 1 })]).map((report) => report.reportId)).toEqual([3, 2, 1])
  })
})

describe("사진의 촬영 위치", () => {
  it("exifr가 계산한 위경도를 쓴다", () => {
    expect(gpsFromExif({ latitude: 37.6167, longitude: 128.7333 })).toEqual({ lat: 37.6167, lon: 128.7333 })
  })

  it("없거나 0,0이거나 범위 밖이면 위치가 없는 것으로 본다", () => {
    expect(gpsFromExif(null)).toBeNull()
    expect(gpsFromExif({ latitude: 0, longitude: 0 })).toBeNull()
    expect(gpsFromExif({ latitude: 91, longitude: 128 })).toBeNull()
    expect(gpsFromExif({ GPSLatitude: [37, 37, 0] })).toBeNull()
  })
})
