"use client"

import { useEffect, useSyncExternalStore } from "react"
import { reportsApi } from "@/lib/api/reports"
import { createPhotoSummaryStore, type SummaryValue } from "./photo-summary"

/** 앱 전체가 함께 쓰는 요약 저장소. 밤이나 목록이 바뀌어도 받은 명소는 다시 묻지 않는다 */
export const photoSummaries = createPhotoSummaryStore((spotIds) => reportsApi.photoSummary(spotIds))

/**
 * 명소 하나의 사진 요약. 같은 차례에 그려진 줄들의 요청은 한 번에 묻는다.
 * 받기 전이면 undefined, 사진이 없거나 받지 못했으면 null이다. 명소가 아니면(`spotId`가 없으면) 묻지 않고 null이다.
 */
export function usePhotoSummary(spotId: number | undefined | null): SummaryValue {
  const value = useSyncExternalStore(
    photoSummaries.subscribe,
    () => (spotId == null ? null : photoSummaries.get(spotId)),
    () => undefined,
  )
  useEffect(() => {
    if (spotId != null && value === undefined) photoSummaries.request(spotId)
  }, [spotId, value])
  return value
}
