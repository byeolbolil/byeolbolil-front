/**
 * 북마크한 곳마다 좋은 밤 알림을 받을지(백엔드 저장소 docs/API.md 10장 "알림 켜고 끄기").
 * 저장하면 켜진 채로 시작한다. 계정의 알림이 꺼져 있으면 이 값과 상관없이 알림이 가지 않는다.
 */

export interface PlaceAlert {
  /** 북마크 ID. 밤 추천의 `BOOKMARK` 장소의 `id`와 같다 */
  id: number
  name: string
  enabled: boolean
}

/** 북마크 목록 응답을 장소별 알림으로 옮긴다. `alertEnabled`가 없는 응답(예전 서버)은 켜진 것으로 본다 */
export function placeAlertsOf(bookmarks: unknown): PlaceAlert[] {
  if (!Array.isArray(bookmarks)) return []
  return bookmarks.flatMap((item) => {
    const bookmark = item as { bookmarkId?: unknown; name?: unknown; alertEnabled?: unknown }
    if (typeof bookmark?.bookmarkId !== "number") return []
    return [
      {
        id: bookmark.bookmarkId,
        name: typeof bookmark.name === "string" && bookmark.name.trim() ? bookmark.name : "북마크한 곳",
        enabled: bookmark.alertEnabled !== false,
      },
    ]
  })
}

/**
 * 장소의 종이 켜져 보이는지. 계정 알림이 켜져 있고 그 장소도 켜져 있어야 실제로 알림이 온다.
 * 목록을 아직 받지 못한 북마크는 기본값(켜짐)으로 본다.
 */
export function bellOn(accountOn: boolean, alerts: readonly PlaceAlert[], bookmarkId: number): boolean {
  if (!accountOn) return false
  return alerts.find((alert) => alert.id === bookmarkId)?.enabled ?? true
}

/** 한 곳의 값만 바꾼다 */
export function withPlaceAlert(alerts: readonly PlaceAlert[], bookmarkId: number, enabled: boolean): PlaceAlert[] {
  return alerts.map((alert) => (alert.id === bookmarkId ? { ...alert, enabled } : alert))
}
