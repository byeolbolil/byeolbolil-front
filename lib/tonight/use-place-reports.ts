"use client"

import { authStore } from "@/lib/store/authStore"
import { reviewList, type SpotReport } from "./reports"
import { useNearbyReports } from "./use-paged-reports"
import { useSpotReports } from "./use-spot-reports"

export type PlaceReportsState =
  | { status: "loading" }
  /** 받지 못했거나 후기를 받지 않는 곳(체험 시설)이다 */
  | { status: "failed" }
  | {
      status: "ready"
      /** 명소의 후기인지, 명소가 아닌 자리의 근처 후기인지 */
      kind: "spot" | "near"
      /** 늦은 밤부터. 명소면 내 지난 후기까지 붙인 것이다(`reviewList`) */
      rows: Array<{ report: SpotReport; mine: boolean; adjacent: boolean }>
      /** 후기 수. 근처 후기는 받은 쪽의 수다 */
      total: number
      /** 근처 후기가 한 쪽을 넘는지 */
      more: boolean
    }

/**
 * 장소 화면의 후기. 명소면 그 명소의 후기를, 아니면 그 좌표 근처(서버 기본 반경)의 후기를 받는다.
 * 장소 화면의 후기 카드와 사진·후기 탭이 이것 하나를 함께 쓴다.
 */
export function usePlaceReports(place: { spotId?: number; lat: number; lon: number }, revision: number): PlaceReportsState {
  const spotId = place.spotId ?? null
  const memberId = useMemberId()
  const spot = useSpotReports(spotId, revision)
  const near = useNearbyReports(spotId === null ? { lat: place.lat, lon: place.lon } : null, revision)
  if (spotId !== null) {
    if (spot.status !== "ready") return spot
    const rows = reviewList(spot.reports, memberId).map(({ report, mine, adjacent }) => ({ report, mine, adjacent }))
    return { status: "ready", kind: "spot", rows, total: Math.max(spot.reports.total, rows.length), more: false }
  }
  const state = near.state
  if (state.status !== "ready") return state
  return {
    status: "ready",
    kind: "near",
    rows: state.reports.map((report) => ({ report, mine: report.mine, adjacent: false })),
    total: state.reports.length,
    more: state.hasNext,
  }
}

/** 로그인한 회원의 번호. 로그인하지 않았거나 모르면 null */
export function useMemberId(): number | null {
  return authStore((auth) => (auth.isAuthenticated && typeof auth.user?.memberId === "number" ? auth.user.memberId : null))
}
