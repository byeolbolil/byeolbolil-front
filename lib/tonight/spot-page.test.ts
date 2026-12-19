import { describe, expect, it } from "vitest"
import { siteVerification } from "@/lib/site"
import { provinceOf } from "./place"
import { shareCardOf } from "./share-card"
import {
  entryPreviewOf,
  jsonLdText,
  sitemapEntries,
  spotGroups,
  spotJsonLd,
  spotPageMetadata,
  spotSearchDescription,
  spotSearchTitle,
  spotsIndexMeta,
  unwrapSpots,
  withAbout,
  type Spot,
} from "./spot-page"
import type { WeekNight, WeekOutlook } from "./week"

const NOW = new Date("2026-12-15T12:00:00Z") // 한국 시간 15일 밤 9시

function night(date: string, level: WeekNight["level"]): WeekNight {
  return {
    date,
    level,
    pattern: level === "NO" ? "CLOUDY_ALL_NIGHT" : "CLEAR_ALL_NIGHT",
    notes: [],
    bestWindow: level === "NO" ? undefined : { start: `${date}T19:00:00+09:00`, end: `${date}T02:00:00+09:00`, hours: 7 },
    moonBrightness: 0.1,
    moon: { illuminatedFraction: 0.2, waxing: true },
    hours: [],
  }
}

const outlook: WeekOutlook = {
  startDate: "2026-12-15",
  dates: ["2026-12-15", "2026-12-16", "2026-12-17"],
  places: [
    {
      type: "SPOT",
      id: 1,
      spotId: 1,
      name: "강릉 안반데기",
      address: "강원특별자치도 강릉시 왕산면 대기리 (멍에전망대)",
      latitude: 37.62633,
      longitude: 128.73942,
      skyBrightness: 3.11,
      skyClass: "RURAL",
      skyRank: 22,
      forecastSource: "OPEN_METEO",
      forecastIssuedAt: "2026-12-15T15:00:00+09:00",
      nights: [night("2026-12-15", "STRONG"), night("2026-12-16", "NO")],
    },
  ],
}

const anbandegi: Spot = {
  id: 1,
  title: "강릉 안반데기",
  kind: "OPEN_SITE",
  address: "강원특별자치도 강릉시 왕산면 대기리 (멍에전망대)",
  viewpoint: "멍에전망대 주차장",
  latitude: 37.62633,
  longitude: 128.73942,
  description: "해발 1,100m 고랭지 배추밭 위의 고원이에요.",
  guide: "멍에전망대 주차장에 대요.",
  tags: [],
}

const spotsBody = {
  success: true,
  data: [
    { id: 1, title: "강릉 안반데기", kind: "OPEN_SITE", address: anbandegi.address, viewpoint: "멍에전망대 주차장", latitude: 37.62633, longitude: 128.73942, description: "고원이에요.", tags: ["PHOTO", "UNKNOWN"] },
    { id: 9, title: "가평 화악터널 쌈지공원", kind: "OPEN_SITE", address: "경기도 가평군 북면 화악리 산228-1", latitude: 37.9, longitude: 127.5, tags: [] },
    { id: 4, title: "화천 조경철천문대", kind: "OPEN_SITE", address: "강원도 화천군 사내면 천문대길 431", latitude: 38.1, longitude: 127.6, tags: [] },
    { id: 200, title: "국립과천과학관", kind: "FACILITY", address: "경기도 과천시 상하벌로 110", latitude: 37.43, longitude: 127.0, tags: [] },
    { id: 300, title: "좌표 없음", kind: "OPEN_SITE" },
    { id: 301, title: "모르는 종류", kind: "PARK", latitude: 37, longitude: 127 },
  ],
}

describe("명소 목록", () => {
  it("이름, 좌표, 종류가 있는 항목만 받고 모르는 태그는 버린다", () => {
    const spots = unwrapSpots(spotsBody)
    expect(spots.map((spot) => spot.id)).toEqual([1, 9, 4, 200])
    expect(spots[0]).toMatchObject({ viewpoint: "멍에전망대 주차장", description: "고원이에요.", tags: ["PHOTO"] })
  })

  it("봉투가 아니면 던진다", () => {
    expect(() => unwrapSpots({ data: [] })).toThrow()
  })

  it("주소에서 시도를 꺼낸다", () => {
    expect(provinceOf("강원특별자치도 강릉시 왕산면")).toBe("강원")
    expect(provinceOf("강원도 화천군 사내면")).toBe("강원")
    expect(provinceOf("내 장소")).toBeNull()
  })
})

describe("서버가 그리는 첫 장소 화면", () => {
  it("주소의 밤을 이번 주에서 골라 명소 소개를 붙인다", () => {
    const preview = entryPreviewOf("2026-12-16", outlook, anbandegi)
    expect(preview?.date).toBe("2026-12-16")
    expect(preview?.dates).toHaveLength(7)
    expect(preview?.place).toMatchObject({
      spotId: 1,
      name: "강릉 안반데기",
      level: "NO",
      viewpoint: "멍에전망대 주차장",
      description: "해발 1,100m 고랭지 배추밭 위의 고원이에요.",
      guide: "멍에전망대 주차장에 대요.",
      skyRank: 22,
    })
  })

  it("날짜가 없거나 지난 밤이면 오늘 밤이다", () => {
    expect(entryPreviewOf(null, outlook, anbandegi)?.date).toBe("2026-12-15")
    expect(entryPreviewOf("2026-12-01", outlook, anbandegi)?.date).toBe("2026-12-15")
  })

  it("명소 목록을 받지 못해도 이번 주만으로 그린다", () => {
    const preview = entryPreviewOf(null, outlook, null)
    expect(preview?.place.name).toBe("강릉 안반데기")
    expect(preview?.place.description).toBeUndefined()
  })

  it("그 밤의 평가가 없으면(겨울 통제) 그리지 않는다", () => {
    const closed: WeekOutlook = {
      ...outlook,
      places: [{ ...outlook.places[0], closedFrom: "2026-11-30", closedUntil: "2027-04-01", nights: [] }],
    }
    expect(entryPreviewOf(null, closed, anbandegi)).toBeNull()
    expect(entryPreviewOf(null, null, anbandegi)).toBeNull()
  })

  it("소개는 없는 값만 채운다", () => {
    const place = entryPreviewOf(null, outlook, null)!.place
    const filled = withAbout({ ...place, guide: "원래 글" }, { guide: "다른 글", description: "소개" })
    expect(filled.guide).toBe("원래 글")
    expect(filled.description).toBe("소개")
    expect(withAbout(place, null)).toBe(place)
  })
})

describe("명소 페이지의 제목과 설명", () => {
  const card = shareCardOf({ kind: "spot", spotId: 1, date: null }, outlook, null, NOW)
  const data = { spot: anbandegi, missing: false, outlook, card }

  it("날짜 없는 주소는 검색어에 맞춘 제목과 실제 값으로 만든 설명이다", () => {
    expect(spotSearchTitle("강릉 안반데기")).toBe("강릉 안반데기 별 보기: 오늘 밤 날씨와 추천 시간 | 별볼일")
    const metadata = spotPageMetadata(1, false, data, "/og/s/1")
    expect(metadata.title).toBe("강릉 안반데기 별 보기: 오늘 밤 날씨와 추천 시간 | 별볼일")
    expect(metadata.description).toBe(
      "강원 강릉 · 멍에전망대 주차장. 오늘 밤은 별 보기 아주 좋아요. 저녁 7시 – 새벽 2시에 맑아요. 국내 상위 22%의 어두운 하늘이에요. 해발 1,100m 고랭지 배추밭 위의 고원이에요.",
    )
    expect(metadata.alternates).toEqual({ canonical: "/s/1" })
    expect(metadata.robots).toBeUndefined()
  })

  it("날짜가 붙은 주소는 공유 카드의 제목을 그대로 두고 대표 주소만 날짜 없는 주소로 적는다", () => {
    const dated = shareCardOf({ kind: "spot", spotId: 1, date: "2026-12-16" }, outlook, null, NOW)
    const metadata = spotPageMetadata(1, true, { ...data, card: dated }, "/og/s/1/2026-12-16")
    expect(metadata.title).toBe("강릉 안반데기 · 12월 16일 수요일 밤")
    expect(metadata.description).toBe("별 보기 어려워요. 초승달.")
    expect(metadata.alternates).toEqual({ canonical: "/s/1" })
    expect(metadata.openGraph).toMatchObject({ title: "강릉 안반데기 · 12월 16일 수요일 밤", images: [{ url: "/og/s/1/2026-12-16" }] })
  })

  it("길이 막힌 밤과 예보가 없는 밤을 설명에 그대로 적는다", () => {
    expect(spotSearchDescription({ address: anbandegi.address, card: { closed: true } })).toBe("강원 강릉. 오늘 밤은 길이 막혀 있어요.")
    expect(spotSearchDescription({ skyClass: "DARK", card: null })).toBe("은하수가 잘 보이는 하늘이에요.")
  })

  it("소개를 붙여 너무 길어지면 소개는 뺀다", () => {
    const description = spotSearchDescription({ address: anbandegi.address, card: null, description: "가".repeat(200) })
    expect(description).toBe("강원 강릉.")
  })

  it("명소 목록에 없는 명소는 색인하지 않는다", () => {
    const missing = spotPageMetadata(99999, false, { spot: null, missing: true, outlook: null, card: shareCardOf({ kind: "spot", spotId: 99999, date: null }, null, null, NOW) }, "/og/s/99999")
    expect(missing.robots).toEqual({ index: false })
  })

  it("백엔드에 닿지 못했을 때는 색인을 막지 않는다", () => {
    const down = spotPageMetadata(1, false, { spot: null, missing: false, outlook: null, card: shareCardOf({ kind: "spot", spotId: 1, date: null }, null, null, NOW) }, "/og/s/1")
    expect(down.robots).toBeUndefined()
    expect(down.alternates).toEqual({ canonical: "/s/1" })
  })
})

describe("구조화 데이터", () => {
  it("받은 값만 넣는다", () => {
    expect(spotJsonLd({ name: "강릉 안반데기", latitude: 37.6, longitude: 128.7 }, "https://www.byeolbolil.com/s/1")).toEqual({
      "@context": "https://schema.org",
      "@type": "Place",
      name: "강릉 안반데기",
      url: "https://www.byeolbolil.com/s/1",
      geo: { "@type": "GeoCoordinates", latitude: 37.6, longitude: 128.7 },
    })
  })

  it("스크립트를 닫는 글이 들어 있어도 닫히지 않는다", () => {
    expect(jsonLdText({ description: "</script><b>" })).toBe('{"description":"\\u003c/script>\\u003cb>"}')
  })
})

describe("사이트맵과 명소 모음", () => {
  const spots = unwrapSpots(spotsBody)

  it("열린 관측지만 번호순으로 싣는다", () => {
    expect(sitemapEntries("https://x.test", spots, ["2027-quadrantids", "2027-perseids"]).map((entry) => entry.url)).toEqual([
      "https://x.test/",
      "https://x.test/spots",
      "https://x.test/events",
      "https://x.test/weekend",
      "https://x.test/guide",
      "https://x.test/guide/first-night",
      "https://x.test/guide/when-to-go",
      "https://x.test/guide/phone-photo",
      "https://x.test/guide/galaxy",
      "https://x.test/guide/iphone",
      "https://x.test/guide/ai",
      "https://x.test/events/2027-quadrantids",
      "https://x.test/events/2027-perseids",
      "https://x.test/s/1",
      "https://x.test/s/4",
      "https://x.test/s/9",
    ])
  })

  it("명소와 현상을 받지 못해도 첫 화면과 모음 페이지는 싣는다", () => {
    expect(sitemapEntries("https://x.test", null, null).map((entry) => entry.url)).toEqual([
      "https://x.test/",
      "https://x.test/spots",
      "https://x.test/events",
      "https://x.test/weekend",
      "https://x.test/guide",
      "https://x.test/guide/first-night",
      "https://x.test/guide/when-to-go",
      "https://x.test/guide/phone-photo",
      "https://x.test/guide/galaxy",
      "https://x.test/guide/iphone",
      "https://x.test/guide/ai",
    ])
  })

  it("시도별로 묶고 묶음 안은 이름순이며 하늘 밝기를 모르면 그 말을 뺀다", () => {
    const groups = spotGroups(spots, new Map([[1, "RURAL" as const]]))
    expect(groups.map((group) => group.province)).toEqual(["경기", "강원"])
    expect(groups[1].spots.map((spot) => spot.title)).toEqual(["강릉 안반데기", "화천 조경철천문대"])
    expect(groups[1].spots[0].sub).toBe("멍에전망대 주차장 · 은하수가 보이는 하늘")
    expect(groups[1].spots[1].sub).toBe("")
  })

  it("명소 모음의 제목에 곳 수와 명소가 많은 시도를 적는다", () => {
    const meta = spotsIndexMeta(spotGroups(spots, new Map()))
    expect(meta.title).toBe("지역별 별 보기 명소 3곳 | 별볼일")
    expect(meta.description).toBe("강원, 경기 등 전국 3곳의 별 보기 명소를 지역별로 모았어요. 명소마다 오늘 밤 날씨와 추천 시간을 알려 드려요.")
  })
})

describe("소유 확인 값", () => {
  it("값이 있는 것만 낸다", () => {
    expect(siteVerification({})).toBeUndefined()
    expect(siteVerification({ GOOGLE_SITE_VERIFICATION: " g1 ", NAVER_SITE_VERIFICATION: "" })).toEqual({ google: "g1" })
    expect(siteVerification({ NAVER_SITE_VERIFICATION: "n1" })).toEqual({ other: { "naver-site-verification": "n1" } })
  })
})
