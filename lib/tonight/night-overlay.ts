/**
 * 지도 타일을 두는 R2 저장소. 자료를 다시 만들면 새 폴더에 올리고 여기를 바꾼다. 파일은 오래 캐시하므로 덮어쓰지 않는다.
 * 올리기 전의 타일은 환경변수로 주소를 바꿔 본다.
 */
const LIGHT_TILES = process.env.NEXT_PUBLIC_LIGHT_TILES_URL ?? "https://tiles.byeolbolil.com/light/2024-1"

/**
 * 광해 지도에 겹치는 자료. 세계를 덮는 래스터 타일이고, 레이어마다 PMTiles 파일 하나다.
 *
 * 백엔드 저장소의 `scripts/lightpollution/render_tiles.py`가 위성 불빛(VIIRS 2024)과 거기서 계산한 하늘 밝기로 그린다.
 * 한국의 하늘 밝기는 밤 추천이 장소마다 읽는 격자와 같은 모형으로 계산한 값이다.
 */
export const LIGHT_MAP = {
  /** 하늘이 어두운 곳. 자연 밤하늘의 5배에서 1배까지 푸른빛이 진해지고, 더 어두우면 청록빛으로 바뀐다 */
  skyDark: `pmtiles://${LIGHT_TILES}/dark.pmtiles`,
  /** 은하수가 보이지 않는 하늘(10배 이상) 둘레의 빛무리 */
  skyGlow: `pmtiles://${LIGHT_TILES}/glow.pmtiles`,
  /** 위성이 본 불빛 */
  lights: `pmtiles://${LIGHT_TILES}/lights.pmtiles`,
} as const

/**
 * 기본 지도. OpenFreeMap의 공개 스타일을 그대로 쓴다. 키와 가입이 필요 없고 상업 이용이 허용되며, 출처 표기
 * (OpenFreeMap © OpenMapTiles Data from OpenStreetMap)가 필요하다. MapLibre가 스타일의 출처를 지도에 자동으로 적는다.
 * https://openfreemap.org/
 */
export const MAP_STYLES = {
  /** 광해와 구름 레이어 아래에 까는 어두운 지도 */
  dark: "https://tiles.openfreemap.org/styles/dark",
  /** 일반 지도 */
  base: "https://tiles.openfreemap.org/styles/liberty",
} as const

/** 처음에 보여주는 범위. 한국을 가운데 두고 상하이 앞바다와 일본 규슈, 혼슈 서쪽까지 들어온다. */
export const START_BOUNDS: [[number, number], [number, number]] = [
  [122.0, 32.0],
  [133.0, 39.5],
]

/** 지도 레이어. 후기 레이어는 광해 지도를 흐리게 깔고 후기가 있는 곳에 카메라 표식을 둔다 */
export type MapLayer = "night" | "cloud" | "reviews" | "base"

export const MAP_LAYERS: ReadonlyArray<{ value: MapLayer; label: string }> = [
  { value: "night", label: "광해 지도" },
  { value: "cloud", label: "구름" },
  { value: "reviews", label: "후기" },
  { value: "base", label: "일반 지도" },
]
