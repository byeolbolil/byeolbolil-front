"use client"

import { useCallback, useEffect, useState } from "react"
import { bookmarksApi } from "@/lib/api/bookmarks"
import { placeAlertsOf, withPlaceAlert, type PlaceAlert } from "./place-alerts"

export interface PlaceAlerts {
  alerts: PlaceAlert[]
  /** 한 곳의 알림을 바꾼다. 화면은 먼저 바꾸고, 서버가 받지 않으면 되돌린 뒤 오류를 던진다 */
  change: (bookmarkId: number, enabled: boolean) => Promise<void>
}

/**
 * 북마크한 곳마다 좋은 밤 알림을 받는지. 밤 추천 응답에는 이 값이 없어서 북마크 목록에서 받는다.
 * `revision`이 바뀌면(북마크를 더하거나 빼서 내 장소가 바뀌면) 다시 받는다.
 */
export function usePlaceAlerts(isAuthenticated: boolean, revision: string): PlaceAlerts {
  const [alerts, setAlerts] = useState<PlaceAlert[]>([])

  useEffect(() => {
    if (!isAuthenticated) {
      setAlerts([])
      return
    }
    let cancelled = false
    bookmarksApi
      .getBookmarkList()
      .then((list) => {
        if (!cancelled) setAlerts(placeAlertsOf(list))
      })
      .catch(() => {
        // 받지 못하면 모든 곳을 기본값(켜짐)으로 보여 준다
      })
    return () => {
      cancelled = true
    }
  }, [isAuthenticated, revision])

  const change = useCallback(async (bookmarkId: number, enabled: boolean) => {
    setAlerts((current) => withPlaceAlert(current, bookmarkId, enabled))
    try {
      await bookmarksApi.changeAlert(bookmarkId, enabled)
    } catch (error) {
      setAlerts((current) => withPlaceAlert(current, bookmarkId, !enabled))
      throw error
    }
  }, [])

  return { alerts, change }
}
