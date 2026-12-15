import { describe, expect, it } from "vitest"
import * as sitemap from "@/app/sitemap"
import * as spotsPage from "@/app/spots/page"
import * as spotPage from "@/app/s/[spotId]/[[...date]]/page"
import * as coordsPage from "@/app/at/[coords]/[[...date]]/page"
import * as eventsPage from "@/app/events/page"
import * as eventPage from "@/app/events/[id]/page"
import * as weekendPage from "@/app/weekend/page"
import * as eventCard from "@/app/og/events/[id]/route"
import * as weekendCard from "@/app/og/weekend/route"
import * as weekendSquareCard from "@/app/og/weekend/square/route"

/**
 * 백엔드에서 받은 값으로 서버가 그리는 경로는 페이지째 캐시하지 않는다. 빌드나 다시 만들 때 백엔드에 닿지 못하면 빈 결과가
 * 한 시간 넘게 굳어 나갔다(2026-12-15, 빈 사이트맵과 빈 명소 모음). 성공한 응답만 담는 데이터 캐시에 맡긴다.
 */
describe("서버가 그리는 경로의 캐시", () => {
  it.each([
    ["sitemap", sitemap],
    ["/spots", spotsPage],
    ["/s/...", spotPage],
    ["/at/...", coordsPage],
    ["/events", eventsPage],
    ["/events/...", eventPage],
    ["/weekend", weekendPage],
    ["/og/events/...", eventCard],
    ["/og/weekend", weekendCard],
    ["/og/weekend/square", weekendSquareCard],
  ])("%s는 요청마다 그린다", (_name, route) => {
    const config = route as { dynamic?: string; revalidate?: unknown }
    expect(config.dynamic).toBe("force-dynamic")
    expect(config.revalidate).toBeUndefined()
  })
})
