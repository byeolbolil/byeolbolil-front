"use client"

import { useEffect } from "react"
import { claimVisit, sendCount, visitBody } from "@/lib/tonight/visit-ref"

/**
 * `?ref=mcp`, `?ref=share` 같은 링크로 들어왔으면 백엔드에 한 번 알린다. 응답은 보지 않고, 실패해도 아무 일도 없다.
 * 앱의 API 클라이언트는 401에 토큰 재발급으로 반응하므로 쓰지 않고, 쿠키 없이 `fetch`로 보낸다.
 */
export function ReportVisitRef() {
  useEffect(() => {
    try {
      const body = visitBody(window.location.search, window.location.pathname)
      if (!body) return
      let session: Storage | null = null
      try {
        session = window.sessionStorage
      } catch {
        // 저장소를 못 쓰는 브라우저
      }
      if (!claimVisit(session, body.source)) return
      sendCount("/api/v1/visits", body)
    } catch {
      // 방문을 세지 못해도 화면에는 영향이 없다
    }
  }, [])
  return null
}
