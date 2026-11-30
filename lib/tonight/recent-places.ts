/**
 * 지도 검색에서 최근에 고른 곳. 이 브라우저의 localStorage에만 두므로 로그인하지 않아도 쓰고, 서버로는 보내지 않는다.
 * 검색 결과로 고른 장소와 좌표를 적어 고른 자리가 함께 쌓인다.
 */
import type { FoundPlace, PlaceProvider } from "./geocode"
import type { Coordinates } from "./settings"

/** 검색창이 고를 수 있는 것. 검색으로 찾은 장소이거나, 좌표를 적어 고른 자리다 */
export type SearchChoice = { kind: "place"; place: FoundPlace } | ({ kind: "point" } & Coordinates)

/** 남겨 두는 개수. 검색창 아래 목록이 스크롤 없이 들어가는 만큼이다 */
export const MAX_RECENT = 8

/** 같은 곳인지는 이름과 소수 넷째 자리(약 10m)까지의 좌표로 본다. 같은 이름의 다른 산은 다른 곳이다 */
export function choiceKey(choice: SearchChoice): string {
  const { lat, lon } = choice.kind === "place" ? choice.place : choice
  const name = choice.kind === "place" ? choice.place.name : ""
  return `${choice.kind}/${name}/${lat.toFixed(4)}/${lon.toFixed(4)}`
}

/** 고른 것을 맨 앞에 두고, 같은 곳의 예전 기록은 뺀다 */
export function addRecent(list: readonly SearchChoice[], choice: SearchChoice, max = MAX_RECENT): SearchChoice[] {
  const key = choiceKey(choice)
  return [choice, ...list.filter((item) => choiceKey(item) !== key)].slice(0, max)
}

export function removeRecent(list: readonly SearchChoice[], choice: SearchChoice): SearchChoice[] {
  const key = choiceKey(choice)
  return list.filter((item) => choiceKey(item) !== key)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isLatLon(lat: unknown, lon: unknown): lat is number {
  return (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
  )
}

/** 저장해 둔 값을 읽는다. 모양이 다른 항목은 버리고, 읽을 수 없으면 빈 목록이다 */
export function parseRecent(raw: string | null): SearchChoice[] {
  if (!raw) return []
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(body)) return []
  let list: SearchChoice[] = []
  for (const item of body) {
    if (!isRecord(item)) continue
    if (item.kind === "point" && isLatLon(item.lat, item.lon)) {
      list.push({ kind: "point", lat: item.lat, lon: item.lon as number })
    } else if (item.kind === "place" && isRecord(item.place)) {
      const { name, address, lat, lon, provider } = item.place
      if (typeof name !== "string" || !name || !isLatLon(lat, lon)) continue
      list.push({
        kind: "place",
        place: {
          name,
          address: typeof address === "string" ? address : "",
          lat,
          lon: lon as number,
          provider: (provider === "KAKAO" ? "KAKAO" : "OSM") satisfies PlaceProvider,
        },
      })
    }
  }
  // 손으로 고친 값이 겹치거나 길어도 화면에는 규칙대로 보인다
  list = list.reduceRight<SearchChoice[]>((kept, item) => addRecent(kept, item, Number.MAX_SAFE_INTEGER), [])
  return list.slice(0, MAX_RECENT)
}
