"use client"

import {
  addProtocol,
  AttributionControl,
  type CanvasSource,
  type ExpressionSpecification,
  Map as MapLibreMap,
  Marker,
  setWorkerUrl,
} from "maplibre-gl"
import "maplibre-gl/dist/maplibre-gl.css"
import { Protocol } from "pmtiles"
import { useEffect, useRef, type ReactNode } from "react"
import {
  blendFields,
  buildSampler,
  coverAt,
  gridCorners,
  paintField,
  type CloudGrid,
  type FieldSampler,
} from "@/lib/tonight/cloud-field"
import { hourAt } from "@/lib/tonight/hours"
import { createLongPress, LONG_PRESS_SLOP_PX } from "@/lib/tonight/long-press"
import {
  START_BOUNDS,
  LIGHT_MAP,
  MAP_STYLES,
  type MapLayer,
} from "@/lib/tonight/night-overlay"
import { placeKey } from "@/lib/tonight/place"
import {
  clusterReportSpots,
  clusterTarget,
  isApproximate,
  type ReportCluster,
  type ReportSpot,
  type ReviewsTarget,
} from "@/lib/tonight/report-map"
import type { Coordinates } from "@/lib/tonight/settings"
import type { ClosedPlace, NightPlace } from "@/lib/tonight/types"
import { levelStars, levelText } from "@/lib/tonight/wording"
import { STAR_PATH } from "../icons"

/** 파일의 목록을 기억해 두므로 지도를 다시 만들어도 하나를 같이 쓴다 */
const pmtiles = new Protocol()

const SVG_NS = "http://www.w3.org/2000/svg"
/** 광해 지도의 레이어. 어두운 하늘은 바다 아래에 깔고, 빛무리와 불빛은 도로 위에 얹는다 */
const SKY_DARK_ID = "sky-dark"
const SKY_GLOW_ID = "sky-glow"
const LIGHTS_ID = "lights"
/** 광해 타일 한 장의 화소 수. 백엔드 저장소의 `render_tiles.py`와 같아야 한다 */
const LIGHT_TILE_SIZE = 512
const CLOUD_ID = "cloud-field"
/** 구름 그림의 가로 화소 수. 격자가 40km 간격이라 이보다 촘촘해도 더 보이는 것이 없다 */
const CLOUD_WIDTH = 288
/** 시각이 바뀔 때 앞 시각의 구름에서 다음 시각의 구름으로 넘어가는 시간 */
const CLOUD_TWEEN_MS = 650
/** 이 줌부터는 모든 표식이 이름을 붙일 후보가 된다. 그보다 멀면 고른 곳과 가장 좋은 곳만 후보다. */
const LABEL_ZOOM = 8.5
/** 고른 위치의 표식에서 이만큼(px) 안을 다시 누르면 고르기를 푼다. 표식(14px)보다 조금 넉넉하게 둔다 */
const PICK_HIT_PX = 14
/** 이보다 짧게 손가락을 대었다 떼면 짧게 누른 것이다. 꾹 누르기(`long-press.ts`)보다 짧아야 한다 */
const TAP_MS = 300

/** 이름을 붙일 차례. 작을수록 먼저 자리를 잡는다 */
function labelRank(element: HTMLElement): number {
  if (element.classList.contains("top")) return 0
  if (element.dataset.mine === "1") return 1
  const order: Record<string, number> = { STRONG: 2, GOOD: 3, MAYBE: 4, NO: 5, CLOSED: 6 }
  return order[element.dataset.level ?? ""] ?? 4
}

function overlaps(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
}

/**
 * 표식의 이름표를 서로, 그리고 다른 표식과 겹치지 않게 고른다. 고른 곳의 이름표는 늘 붙이고, 나머지는 가장 좋은 곳,
 * 내 장소, 등급 순으로 자리가 남을 때만 붙인다. 멀리서 볼 때 이름표가 다른 표식을 덮어 가리던 것을 막는다.
 */
function layoutLabels(container: HTMLElement, zoom: number) {
  const pins = [...container.querySelectorAll<HTMLElement>(".pin")]
  const candidates = pins.filter((pin) => pin.classList.contains("sel") || pin.classList.contains("top") || zoom >= LABEL_ZOOM)
  // 크기를 재려고 후보의 이름표를 모두 켠 뒤, 자리를 못 잡은 것을 끈다
  for (const pin of pins) pin.classList.toggle("lbl", candidates.includes(pin))
  const marks = new Map(pins.map((pin) => [pin, pin.querySelector(".mk")?.getBoundingClientRect() ?? null]))
  const taken: DOMRect[] = []
  const ordered = [...candidates].sort((a, b) => Number(b.classList.contains("sel")) - Number(a.classList.contains("sel")) || labelRank(a) - labelRank(b))
  for (const pin of ordered) {
    const label = pin.querySelector(".pl")?.getBoundingClientRect()
    if (!label) continue
    const selected = pin.classList.contains("sel")
    const blocked =
      taken.some((rect) => overlaps(rect, label)) ||
      pins.some((other) => {
        const mark = other !== pin ? marks.get(other) : null
        return mark ? overlaps(mark, label) : false
      })
    if (blocked && !selected) {
      pin.classList.remove("lbl")
      continue
    }
    taken.push(label)
  }
}
/** 검색으로 고른 곳으로 옮길 때 적어도 이만큼은 당긴다. 군 하나가 화면에 들어오는 정도다 */
const SEARCH_ZOOM = 9.5
/** 위치 맞추기를 눌렀을 때 이미 그곳을 보고 있다고 치는 화면 거리(px) */
const RECENTER_SLACK = 24
/** 꾹 눌러 고른 뒤 이 시간(ms) 안에 들어온 누르기는 손가락을 뗀 것으로 본다. 근거 자료가 없는 값이다 */
const PRESS_RELEASE_MS = 1500
const FIT_PADDING = 28

// MapLibre 6은 워커를 별도 파일로 두고 그 주소를 알려 줘야 한다. 번들러가 파일을 정적 자산으로 내보낸다.
const WORKER_URL = new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href

interface NightMapProps {
  places: readonly NightPlace[]
  /** 고른 장소의 키. 표식을 키우고 이름을 붙인다 */
  selectedKey: string | null
  /** 가장 좋은 곳의 키. 항상 이름을 붙인다 */
  topKey: string | null
  layer: MapLayer
  /** 구름 레이어에서 고른 시각 */
  cloudTime: string | null
  /** 구름장을 그릴 격자와 고른 시각의 값. 없으면 구름장 없이 표식만 칠한다 */
  cloudGrid?: CloudGrid | null
  cloudCover?: readonly number[] | null
  onSelect: (key: string) => void
  /** 지도의 빈 곳을 눌러 고른 위치 */
  pick?: Coordinates | null
  onPick?: (position: Coordinates) => void
  /** 고른 위치의 표식을 다시 눌렀을 때. 고르기를 푼다 */
  onClearPick?: () => void
  /** 이동 시간을 재는 출발 위치. 있으면 지도에 표시한다 */
  origin?: Coordinates | null
  /** 지도를 옮겨 보여 줄 곳. `at`이 바뀌면 같은 좌표라도 다시 옮긴다. `zoom`이 있으면 적어도 그만큼 당긴다 */
  focus?: (Coordinates & { at: number; zoom?: number }) | null
  /** 후기 레이어에 올릴 자리. 후기 레이어일 때만 그린다 */
  reportSpots?: readonly ReportSpot[] | null
  /** 후기 표식을 눌렀을 때. 그 근처의 후기 화면을 연다 */
  onOpenReports?: (target: ReviewsTarget) => void
  /** 후기의 위치 보기로 찍은 표식 */
  mark?: Coordinates | null
  /** 더 어두운 곳 찾기 모드. 기준 자리와 찾은 자리들(가까운 곳부터), 그 가운데 고른 것 */
  darker?: DarkerOnMap | null
  /** 찾은 자리의 표식을 눌렀을 때. 몇 번째인지를 받는다 */
  onSelectDarker?: (index: number) => void
  /** 그 밤에 길이 막힌 명소. 광해 지도와 일반 지도에 흐린 표식으로 올린다 */
  closed?: readonly ClosedPlace[] | null
  /** 막힌 명소의 표식을 눌렀을 때 */
  onSelectClosed?: (place: ClosedPlace) => void
  /** 지도를 화면 가득 펼쳤는지 */
  full?: boolean
  onToggleFull?: () => void
  /** 지도 위 오른쪽에 놓는 조작부(레이어 전환) */
  controls?: ReactNode
  /** 지도 위에 얹는 카드들 */
  children?: ReactNode
}

function styleUrl(layer: MapLayer): string {
  return layer === "base" ? MAP_STYLES.base : MAP_STYLES.dark
}

/** 어두운 공개 스타일이 가리키지만 스프라이트에는 없는 아이콘. 그대로 두면 지도를 그릴 때마다 경고가 난다. */
const MISSING_ICON = "circle-11"

/**
 * 공개 스타일의 도로 번호 방패 레이어. 필터가 값이 없는 도로에서 형식 경고를 내고(확대하면 그려지기 시작한다),
 * 한국 지도에는 필요 없는 미국식 방패라 스타일을 읽을 때 뺀다.
 */
const SHIELD_LAYERS = ["road_shield_us", "highway-shield-us-interstate", "highway-shield-non-us"]

/** 지명을 한글로 적는다. OpenMapTiles의 `name`은 그 지역의 표기라서 한국 안에서는 한글이다. */
function localizeLabels(map: MapLibreMap) {
  for (const id of SHIELD_LAYERS) {
    if (map.getLayer(id)) map.removeLayer(id)
  }
  for (const layer of map.getStyle().layers) {
    if (layer.type !== "symbol") continue
    const icon = map.getLayoutProperty(layer.id, "icon-image")
    if (icon && JSON.stringify(icon).includes(MISSING_ICON)) map.setLayoutProperty(layer.id, "icon-image", undefined)
    const field = map.getLayoutProperty(layer.id, "text-field")
    if (field && JSON.stringify(field).includes("name:latin")) {
      map.setLayoutProperty(layer.id, "text-field", ["coalesce", ["get", "name:ko"], ["get", "name"]])
    }
  }
}

/** 어두운 지도를 화면의 남색에 맞추고, 그 위에 광해 지도를 얹는다. 지명은 광해 위에 오도록 글자 레이어 아래에 넣는다. */
function decorateDark(map: MapLibreMap, layer: MapLayer) {
  const paint: Array<[string, "background-color" | "fill-color" | "line-color", string]> = [
    ["background", "background-color", "#11152a"],
    ["water", "fill-color", "#060916"],
    ["waterway", "line-color", "#060916"],
    ["landcover_wood", "fill-color", "#141a33"],
    ["landuse_park", "fill-color", "#141a33"],
    ["building", "fill-color", "#0d1124"],
  ]
  for (const [id, property, value] of paint) {
    if (map.getLayer(id)) map.setPaintProperty(id, property, value)
  }
  // 빙하를 칠하는 레이어는 광해 지도 위에 있어서 그린란드와 남극의 푸른빛을 가린다
  if (map.getLayer("landcover_glacier")) map.setPaintProperty("landcover_glacier", "fill-opacity", 0)
  for (const styleLayer of map.getStyle().layers) {
    if (styleLayer.type === "symbol" && styleLayer.id.startsWith("place_")) {
      // 밝은 불빛 위에서도 읽히도록 글자를 밝게 하고 어두운 테두리를 두른다
      map.setPaintProperty(styleLayer.id, "text-color", "#d9deec")
      map.setPaintProperty(styleLayer.id, "text-halo-color", "rgba(8, 11, 26, 0.9)")
      map.setPaintProperty(styleLayer.id, "text-halo-width", 1.4)
    }
  }
  attachLightMap(map)
  tuneOverlay(map, layer)
}

/**
 * 광해 지도를 얹는다. 하늘 밝기는 양 끝만 칠한다. 어두운 곳은 푸르게(어두울수록 진하게), 은하수가 안 보이는 도시 둘레는
 * 빛무리로 그린다. 불빛이 나오는 자리는 위성 불빛으로 따로 보여 준다.
 */
function attachLightMap(map: MapLibreMap) {
  const layers = map.getStyle().layers
  // 바다를 칠하는 레이어 아래에 넣으면 바다 위의 푸른빛이 가려져 땅에만 남는다
  const water = layers.find((styleLayer) => styleLayer.id === "water")?.id
  // 도로와 경계선까지 덮고 지명만 위에 남긴다. 글자 레이어가 선 레이어 사이에 섞여 있어서 마지막 선 레이어 다음을 찾는다
  let lastShape = -1
  layers.forEach((styleLayer, index) => {
    if (styleLayer.type !== "symbol") lastShape = index
  })
  const aboveShapes = layers[lastShape + 1]?.id

  const raster = (id: string, url: string, before: string | undefined) => {
    if (!map.getSource(id)) map.addSource(id, { type: "raster", url, tileSize: LIGHT_TILE_SIZE })
    if (!map.getLayer(id)) {
      map.addLayer({ id, type: "raster", source: id, paint: { "raster-fade-duration": 0 } }, before)
    }
  }
  raster(SKY_DARK_ID, LIGHT_MAP.skyDark, water ?? aboveShapes)
  raster(SKY_GLOW_ID, LIGHT_MAP.skyGlow, aboveShapes)
  raster(LIGHTS_ID, LIGHT_MAP.lights, aboveShapes)
}

/** 구름장을 그리는 캔버스와, 지금 지도에 보이는 값 */
interface CloudPainter {
  canvas: HTMLCanvasElement
  context: CanvasRenderingContext2D
  image: ImageData
  sampler: FieldSampler
  grid: CloudGrid
  /** 지금 그려져 있는 값. 아직 아무것도 그리지 않았으면 null */
  shown: Float32Array | null
  frame: number | null
}

function isSameGrid(a: CloudGrid, b: CloudGrid): boolean {
  return a.south === b.south && a.west === b.west && a.step === b.step && a.rows === b.rows && a.columns === b.columns
}

function createCloudPainter(grid: CloudGrid): CloudPainter | null {
  const sampler = buildSampler(grid, CLOUD_WIDTH)
  const canvas = document.createElement("canvas")
  canvas.width = sampler.width
  canvas.height = sampler.height
  const context = canvas.getContext("2d")
  if (!context) return null
  const image = context.createImageData(sampler.width, sampler.height)
  return { canvas, context, image, sampler, grid, shown: null, frame: null }
}

/** 지도 스타일에 구름 그림을 얹는다. 위성 불빛 위, 지명 아래에 둔다. 스타일을 갈아 끼우면 다시 불러야 한다 */
function attachCloudLayer(map: MapLibreMap, painter: CloudPainter) {
  if (!map.getSource(CLOUD_ID)) {
    map.addSource(CLOUD_ID, {
      type: "canvas",
      canvas: painter.canvas,
      coordinates: gridCorners(painter.grid),
      animate: false,
    })
  }
  if (!map.getLayer(CLOUD_ID)) {
    const layers = map.getStyle().layers
    const overlayIndex = layers.findIndex((styleLayer) => styleLayer.id === LIGHTS_ID)
    const firstLabel = layers.find((styleLayer, index) => index > overlayIndex && styleLayer.type === "symbol")
    map.addLayer(
      {
        id: CLOUD_ID,
        type: "raster",
        source: CLOUD_ID,
        paint: { "raster-fade-duration": 0, "raster-resampling": "linear" },
      },
      firstLabel?.id,
    )
  }
}

function detachCloudLayer(map: MapLibreMap) {
  if (map.getLayer(CLOUD_ID)) map.removeLayer(CLOUD_ID)
  if (map.getSource(CLOUD_ID)) map.removeSource(CLOUD_ID)
}

/** 캔버스에 값을 칠하고 지도가 그것을 다시 읽게 한다 */
function drawCloud(map: MapLibreMap, painter: CloudPainter, field: Float32Array) {
  paintField(painter.image.data, painter.sampler, field)
  painter.context.putImageData(painter.image, 0, 0)
  const source = map.getSource(CLOUD_ID) as CanvasSource | undefined
  // 움직이지 않는 캔버스 소스는 play와 pause를 이어 불러야 그림을 다시 읽는다
  source?.play()
  source?.pause()
  map.triggerRepaint()
}

/** 구름과 후기 레이어에서는 그 위의 것과 표식이 잘 보이도록 광해를 흐리게 둔다. */
function tuneOverlay(map: MapLibreMap, layer: MapLayer) {
  if (!map.getLayer(LIGHTS_ID)) return
  const cloud = layer === "cloud" || layer === "reviews"
  // 불빛과 빛무리는 가까이 당기면 지명과 길이 묻히지 않도록 옅게 한다
  const fade = (strength: number, near: number): ExpressionSpecification => [
    "interpolate",
    ["linear"],
    ["zoom"],
    7,
    strength,
    11,
    strength * near,
  ]
  map.setPaintProperty(LIGHTS_ID, "raster-opacity", fade(cloud ? 0.4 : 1, 0.7))
  map.setPaintProperty(LIGHTS_ID, "raster-saturation", cloud ? -0.6 : 0)
  map.setPaintProperty(SKY_GLOW_ID, "raster-opacity", fade(cloud ? 0.3 : 1, 0.6))
  map.setPaintProperty(SKY_DARK_ID, "raster-opacity", cloud ? 0.35 : 1)
}

/** 내 장소 표식에 그리는 책갈피 */
const BOOKMARK_PATH = "M6.5 3.5h11v17L12 16.8l-5.5 3.7Z"
/** 막힌 명소 표식의 가로 막대 */
const CLOSED_PATH = "M5 10.5h14v3H5Z"

function glyphSvg(d: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg")
  svg.setAttribute("viewBox", "0 0 24 24")
  svg.setAttribute("aria-hidden", "true")
  const path = document.createElementNS(SVG_NS, "path")
  path.setAttribute("d", d)
  svg.appendChild(path)
  return svg
}

function starSvg(opacity: number): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg")
  svg.setAttribute("viewBox", "0 0 24 24")
  svg.setAttribute("aria-hidden", "true")
  const path = document.createElementNS(SVG_NS, "path")
  path.setAttribute("d", STAR_PATH)
  path.setAttribute("opacity", String(opacity))
  svg.appendChild(path)
  return svg
}

/** 카메라. 후기 표식에 그린다(icons.tsx의 CameraIcon과 같은 모양) */
function cameraSvg(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg")
  svg.setAttribute("viewBox", "0 0 24 24")
  svg.setAttribute("aria-hidden", "true")
  const body = document.createElementNS(SVG_NS, "path")
  body.setAttribute("d", "M4 8.5h3l1.5-2.5h7L17 8.5h3v10H4z")
  const lens = document.createElementNS(SVG_NS, "circle")
  lens.setAttribute("cx", "12")
  lens.setAttribute("cy", "13")
  lens.setAttribute("r", "3.2")
  svg.append(body, lens)
  return svg
}

/**
 * 후기 묶음 하나의 표식. 한 자리면 카메라에 후기 수를, 여럿을 묶었으면 수만 둔다. 위치를 공개하지 않은 지역 묶음은
 * 테두리를 점선으로 그려 정확한 자리가 아니라는 것을 보인다.
 */
function reportMarkerElement(cluster: ReportCluster): HTMLButtonElement {
  const element = document.createElement("button")
  element.type = "button"
  element.className = "rpin"
  const single = cluster.members.length === 1 ? cluster.members[0] : null
  element.dataset.approx = isApproximate(cluster) ? "1" : "0"
  element.dataset.group = single ? "0" : "1"
  if (single) element.appendChild(cameraSvg())
  if (!single || cluster.count > 1) {
    const count = document.createElement("b")
    count.textContent = String(cluster.count)
    element.appendChild(count)
  }
  const place = single
    ? single.kind === "area"
      ? `${single.name ?? "이름 모를 지역"} 근처`
      : (single.name ?? "후기가 있는 곳")
    : "이 근처"
  element.setAttribute("aria-label", `${place} 후기 ${cluster.count}개`)
  return element
}

interface MarkerEntry {
  marker: Marker
  element: HTMLButtonElement
}

/** 표식 하나의 모양을 지금 상태에 맞춘다. */
function paintMarker(
  entry: MarkerEntry,
  place: NightPlace,
  state: {
    selected: boolean
    top: boolean
    layer: MapLayer
    cloudTime: string | null
    /** 구름 격자에서 읽은 그 자리의 구름량. 장소의 시간 예보에 그 시각이 없을 때(다른 밤을 띄울 때) 쓴다 */
    gridCover: number | null
  },
) {
  const { element, marker } = entry
  const stars = levelStars(place.level)
  const mine = place.type === "BOOKMARK"
  // MapLibre가 붙인 클래스(위치를 잡는 데 쓴다)를 지우지 않도록 필요한 것만 켜고 끈다
  element.classList.add("pin")
  element.classList.toggle("sel", state.selected)
  element.classList.toggle("top", state.top)
  element.style.zIndex = state.selected ? "3" : state.top ? "2" : "1"
  element.replaceChildren()

  const mark = document.createElement("span")
  mark.className = "mk"
  const label = document.createElement("span")
  label.className = "pl"
  label.textContent = place.name

  if (state.layer === "cloud") {
    const hour = state.cloudTime ? hourAt(place.hours, state.cloudTime) : undefined
    // 그 장소의 그 시각 예보값을 먼저 쓰고, 없으면 구름 격자에서 읽은 값을 쓴다
    const cloudCover = hour ? hour.cloudCover : state.gridCover
    const dot = document.createElement("i")
    if (cloudCover !== null) {
      // 금색(구름 0%)에서 회색(100%)으로 이어지는 색
      dot.className = "cdot"
      dot.style.background = `color-mix(in oklch, var(--cloud) ${cloudCover}%, var(--star))`
      const cover = document.createElement("span")
      cover.className = "cc"
      cover.textContent = `구름 ${cloudCover}%`
      label.appendChild(cover)
      element.setAttribute("aria-label", `${place.name}, 구름 ${cloudCover}%`)
    } else {
      dot.className = "cdot none"
      const cover = document.createElement("span")
      cover.className = "cc"
      cover.textContent = "예보 없음"
      label.appendChild(cover)
      element.setAttribute("aria-label", `${place.name}, 이 시각 예보 없음`)
    }
    mark.appendChild(dot)
  } else {
    // 등급은 배지의 색과 크기로 구분한다(tonight.css의 .pin .mk.badge)
    mark.classList.add("badge")
    // 내 장소는 별 대신 책갈피를 그린다. 별 보기 어려운 밤에도 어디에 저장해 뒀는지는 보여야 한다
    if (mine) mark.appendChild(glyphSvg(BOOKMARK_PATH))
    else if (stars > 0) mark.appendChild(starSvg(1))
    element.setAttribute("aria-label", `${mine ? "북마크 " : ""}${place.name}, ${levelText(place.level)}`)
  }
  element.dataset.level = state.layer === "cloud" ? "" : place.level
  element.dataset.mine = mine ? "1" : "0"
  element.append(mark, label)
  // 표식의 가운데가 좌표에 오도록 표식 너비의 절반만큼 왼쪽으로 민다. 너비는 tonight.css와 같아야 한다
  const badge = place.level === "STRONG" ? 26 : place.level === "NO" ? (mine ? 20 : 14) : 22
  const width = state.selected ? 30 : state.layer === "cloud" ? 20 : badge
  marker.setOffset([-width / 2, 0])
}

/**
 * MapLibre 지도. 추천 장소를 표식으로 올리고 레이어에 따라 모양을 바꾼다.
 * 광해는 하늘 밝기의 양 끝(어두운 곳은 푸르게, 도시 둘레는 빛무리)과 위성 불빛을 겹친 것, 구름은 격자 예보로 그린 구름장과 장소별 시간 예보로 칠한 표식, 일반 지도는 기본 지도만이다.
 */
/** 더 어두운 곳 찾기 모드에서 지도에 그릴 것 */
export interface DarkerOnMap {
  origin: Coordinates
  places: readonly Coordinates[]
  /** 고른 곳이 몇 번째인지. 고르지 않았으면 null */
  selected: number | null
}

/**
 * 찾은 곳의 목록 카드가 지도 아래쪽을 덮는 높이(px). 지도를 맞출 때 이만큼 비운다.
 * 줄을 펼치면 카드가 그 줄의 링크만큼(두 줄로 넘어가면 110px쯤) 높아지므로 그 몫과 표식의 반지름을 더해 둔다. 지도의 70%를 넘게 비우지는 않는다
 */
const DARKER_ROW_OPEN_ROOM = 130

function darkerCardRoom(map: MapLibreMap): number {
  const container = map.getContainer()
  const card = container.closest(".mapstack")?.querySelector<HTMLElement>(".finder")
  if (!card) return 0
  const box = container.getBoundingClientRect()
  const covered = box.bottom - card.getBoundingClientRect().top + DARKER_ROW_OPEN_ROOM
  return Math.round(Math.max(0, Math.min(covered, box.height * 0.7)))
}

export default function NightMap({
  places,
  selectedKey,
  topKey,
  layer,
  cloudTime,
  cloudGrid = null,
  cloudCover = null,
  onSelect,
  pick = null,
  onPick,
  onClearPick,
  origin = null,
  focus = null,
  reportSpots = null,
  onOpenReports,
  mark = null,
  darker = null,
  onSelectDarker,
  closed = null,
  onSelectClosed,
  full = false,
  onToggleFull,
  controls,
  children,
}: NightMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markersRef = useRef(new Map<string, MarkerEntry>())
  const layerRef = useRef(layer)
  const styleRef = useRef(styleUrl(layer))
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const onPickRef = useRef(onPick)
  onPickRef.current = onPick
  const onClearPickRef = useRef(onClearPick)
  onClearPickRef.current = onClearPick
  const pickRef = useRef(pick)
  pickRef.current = pick
  const onOpenReportsRef = useRef(onOpenReports)
  onOpenReportsRef.current = onOpenReports
  const reportMarkersRef = useRef<Marker[]>([])
  const markMarkerRef = useRef<Marker | null>(null)
  const pickMarkerRef = useRef<Marker | null>(null)
  const darkerMarkersRef = useRef<Marker[]>([])
  const onSelectDarkerRef = useRef(onSelectDarker)
  onSelectDarkerRef.current = onSelectDarker
  const closedMarkersRef = useRef<Marker[]>([])
  const onSelectClosedRef = useRef(onSelectClosed)
  onSelectClosedRef.current = onSelectClosed
  const originMarkerRef = useRef<Marker | null>(null)
  const cloudPainterRef = useRef<CloudPainter | null>(null)
  /** 스타일을 갈아 끼운 뒤 구름 그림을 다시 얹는 함수. 그릴 것이 없으면 아무것도 하지 않는다 */
  const restoreCloudRef = useRef<() => void>(() => {})
  /** 지도 스타일을 다 읽어서 레이어를 얹을 수 있는지. 스타일을 갈아 끼우는 동안은 false다 */
  const styleReadyRef = useRef(false)
  layerRef.current = layer

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    setWorkerUrl(WORKER_URL)
    // 광해 타일은 PMTiles 파일에서 필요한 부분만 읽는다. 여러 번 불러도 같은 이름을 다시 맡을 뿐이다
    addProtocol("pmtiles", pmtiles.tile)
    const map = new MapLibreMap({
      container,
      style: styleRef.current,
      bounds: START_BOUNDS,
      fitBoundsOptions: { padding: FIT_PADDING },
      minZoom: 2,
      maxZoom: 12,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    })
    map.touchZoomRotate.disableRotation()
    map.keyboard.disableRotation()
    map.addControl(new AttributionControl({ compact: true }), "bottom-right")
    map.on("style.load", () => {
      localizeLabels(map)
      if (layerRef.current !== "base") decorateDark(map, layerRef.current)
      styleReadyRef.current = true
      restoreCloudRef.current()
    })
    // 위치 고르기. 마우스는 누르면 고르고, 손가락은 꾹 눌러야 고른다. 손가락으로 한 번 누르는 것은 두 번 눌러 확대하기나
    // 지도 옮기기의 시작이기도 해서, 누르자마자 고르면 확대하려다 엉뚱한 곳을 고르게 된다
    let lastTouch = 0
    /** 고른 위치의 표식 위를 눌렀는지. 같은 자리를 다시 누르면 고르기를 푼다 */
    const hitsPick = (point: { x: number; y: number }) => {
      const current = pickRef.current
      if (!current) return false
      const at = map.project([current.lon, current.lat])
      return Math.hypot(at.x - point.x, at.y - point.y) <= PICK_HIT_PX
    }
    /** 꾹 눌러 자리를 고른 때. 손가락을 떼면 같은 자리에 누르기가 한 번 더 들어와서, 그것이 방금 고른 자리를 풀지 않게 한다 */
    let pressedAt = 0
    const longPress = createLongPress((point: { x: number; y: number }) => {
      if (hitsPick(point)) {
        onClearPickRef.current?.()
        return
      }
      const lngLat = map.unproject([point.x, point.y])
      navigator.vibrate?.(15)
      pressedAt = Date.now()
      onPickRef.current?.({ lat: lngLat.lat, lon: lngLat.lng })
    })
    const canvas = map.getCanvas()
    /** 손가락으로 짧게 누른 자리. 고른 자리의 표식을 짧게 눌렀으면 고르기를 푼다 */
    let tap: { x: number; y: number; at: number } | null = null
    const onTouchStart = (event: TouchEvent) => {
      lastTouch = Date.now()
      const touch = event.touches[0]
      // 지도 위의 표식, 검색창, 카드를 누른 것은 세지 않는다
      if (!touch || event.target !== canvas) {
        longPress.cancel()
        tap = null
        return
      }
      const rect = canvas.getBoundingClientRect()
      tap = event.touches.length === 1 ? { x: touch.clientX - rect.left, y: touch.clientY - rect.top, at: lastTouch } : null
      longPress.start(touch.clientX, touch.clientY, event.touches.length, {
        x: touch.clientX - rect.left,
        y: touch.clientY - rect.top,
      })
    }
    const onTouchMove = (event: TouchEvent) => {
      lastTouch = Date.now()
      const touch = event.touches[0]
      if (touch) longPress.move(touch.clientX, touch.clientY)
      // 손가락이 조금 떨리는 것은 누른 것으로 두고, 꾹 누르기와 같은 거리보다 멀리 움직이면 지도를 끈 것이다
      if (tap && (!touch || event.touches.length > 1 || Math.hypot(touch.clientX - canvas.getBoundingClientRect().left - tap.x, touch.clientY - canvas.getBoundingClientRect().top - tap.y) > LONG_PRESS_SLOP_PX)) tap = null
    }
    const onTouchEnd = () => {
      lastTouch = Date.now()
      longPress.cancel()
      if (tap && lastTouch - tap.at < TAP_MS && hitsPick(tap)) onClearPickRef.current?.()
      tap = null
    }
    // Android는 길게 누르면 브라우저 메뉴를 띄우려 한다
    const onContextMenu = (event: Event) => {
      if (event.target === canvas) event.preventDefault()
    }
    container.addEventListener("touchstart", onTouchStart, { passive: true })
    container.addEventListener("touchmove", onTouchMove, { passive: true })
    container.addEventListener("touchend", onTouchEnd)
    container.addEventListener("touchcancel", onTouchEnd)
    container.addEventListener("contextmenu", onContextMenu)
    map.on("movestart", () => longPress.cancel())
    map.on("click", (event) => {
      // 꾹 누르던 손가락을 뗀 것이면 방금 고른 자리를 그대로 둔다
      if (Date.now() - pressedAt < PRESS_RELEASE_MS) return
      // 고른 자리를 다시 누르면 손가락이든 마우스든 고르기를 푼다
      if (hitsPick(event.point)) {
        onClearPickRef.current?.()
        return
      }
      // 손가락이 만든 누르기는 꾹 누르기가 맡는다
      if (Date.now() - lastTouch < 800) return
      onPickRef.current?.({ lat: event.lngLat.lat, lon: event.lngLat.lng })
    })
    // 이름표는 지도가 멈췄을 때 겹치지 않게 다시 고른다
    map.on("moveend", () => layoutLabels(container, map.getZoom()))
    map.on("resize", () => layoutLabels(container, map.getZoom()))
    mapRef.current = map
    const markers = markersRef.current

    return () => {
      longPress.cancel()
      container.removeEventListener("touchstart", onTouchStart)
      container.removeEventListener("touchmove", onTouchMove)
      container.removeEventListener("touchend", onTouchEnd)
      container.removeEventListener("touchcancel", onTouchEnd)
      container.removeEventListener("contextmenu", onContextMenu)
      for (const entry of markers.values()) entry.marker.remove()
      markers.clear()
      pickMarkerRef.current = null
      darkerMarkersRef.current = []
      for (const marker of closedMarkersRef.current) marker.remove()
      closedMarkersRef.current = []
      originMarkerRef.current = null
      for (const marker of reportMarkersRef.current) marker.remove()
      reportMarkersRef.current = []
      markMarkerRef.current = null
      if (cloudPainterRef.current?.frame != null) cancelAnimationFrame(cloudPainterRef.current.frame)
      cloudPainterRef.current = null
      styleReadyRef.current = false
      map.remove()
      mapRef.current = null
    }
  }, [])

  // 레이어 전환. 일반 지도와 어두운 지도는 스타일이 달라서 갈아 끼우고, 광해와 구름 사이는 광해의 세기만 바꾼다
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const wanted = styleUrl(layer)
    if (styleRef.current !== wanted) {
      styleRef.current = wanted
      styleReadyRef.current = false
      map.setStyle(wanted)
    } else {
      tuneOverlay(map, layer)
    }
  }, [layer])

  // 구름장. 고른 시각이 바뀌면 앞 시각의 구름에서 새 시각의 구름으로 천천히 넘어간다
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const hide = () => {
      const painter = cloudPainterRef.current
      if (painter?.frame != null) cancelAnimationFrame(painter.frame)
      if (painter) {
        painter.frame = null
        painter.shown = null
      }
      restoreCloudRef.current = () => {}
      if (styleReadyRef.current) detachCloudLayer(map)
    }
    if (layer !== "cloud" || !cloudGrid || !cloudCover) {
      hide()
      return
    }

    let painter = cloudPainterRef.current
    if (!painter || !isSameGrid(painter.grid, cloudGrid)) {
      hide()
      painter = createCloudPainter(cloudGrid)
      cloudPainterRef.current = painter
    }
    if (!painter) return
    const active = painter
    const target = Float32Array.from(cloudCover)

    const show = () => {
      attachCloudLayer(map, active)
      if (active.frame != null) cancelAnimationFrame(active.frame)
      // 넘어가는 도중에 다음 시각이 오면 지금 보이는 값에서 이어 간다
      const from = active.shown ? Float32Array.from(active.shown) : null
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      if (!from || reduceMotion) {
        active.shown = target
        active.frame = null
        drawCloud(map, active, target)
        return
      }
      const start = performance.now()
      const mixed = new Float32Array(target.length)
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / CLOUD_TWEEN_MS)
        drawCloud(map, active, blendFields(from, target, t, mixed))
        if (t < 1) {
          active.shown = mixed
          active.frame = requestAnimationFrame(step)
        } else {
          active.shown = target
          active.frame = null
        }
      }
      active.frame = requestAnimationFrame(step)
    }

    // 스타일이 아직 바뀌는 중이면 다 바뀐 뒤에 얹는다
    restoreCloudRef.current = show
    if (styleReadyRef.current) show()
  }, [layer, cloudGrid, cloudCover])

  // 표식 맞추기
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const markers = markersRef.current
    const seen = new Set<string>()
    for (const place of places) {
      const key = placeKey(place)
      seen.add(key)
      let entry = markers.get(key)
      if (!entry) {
        const element = document.createElement("button")
        element.type = "button"
        element.addEventListener("click", (event) => {
          event.stopPropagation()
          onSelectRef.current(key)
        })
        const marker = new Marker({ element, anchor: "left" }).setLngLat([place.longitude, place.latitude]).addTo(map)
        entry = { marker, element }
        markers.set(key, entry)
      } else {
        entry.marker.setLngLat([place.longitude, place.latitude])
      }
      paintMarker(entry, place, {
        selected: key === selectedKey,
        top: key === topKey,
        layer,
        cloudTime,
        gridCover: cloudGrid && cloudCover ? coverAt(cloudGrid, cloudCover, place.latitude, place.longitude) : null,
      })
    }
    for (const [key, entry] of markers) {
      if (!seen.has(key)) {
        entry.marker.remove()
        markers.delete(key)
      }
    }
    if (containerRef.current) layoutLabels(containerRef.current, map.getZoom())
  }, [places, selectedKey, topKey, layer, cloudTime, cloudGrid, cloudCover])

  // 길이 막힌 명소. 등급이 없으므로 구름과 후기 레이어에서는 그리지 않는다
  const showClosed = layer === "night" || layer === "base"
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    for (const marker of closedMarkersRef.current) marker.remove()
    closedMarkersRef.current = []
    if (!closed || !showClosed) return
    closedMarkersRef.current = closed.map((place) => {
      const element = document.createElement("button")
      element.type = "button"
      element.className = "pin closed"
      element.dataset.level = "CLOSED"
      element.setAttribute("aria-label", `${place.name}, 길이 막혀 있어요`)
      const mark = document.createElement("span")
      mark.className = "mk badge"
      mark.appendChild(glyphSvg(CLOSED_PATH))
      const label = document.createElement("span")
      label.className = "pl"
      label.textContent = place.name
      element.append(mark, label)
      element.addEventListener("click", (event) => {
        event.stopPropagation()
        onSelectClosedRef.current?.(place)
      })
      // 표식의 가운데가 좌표에 오도록 너비(tonight.css의 20px)의 절반만큼 민다
      return new Marker({ element, anchor: "left", offset: [-10, 0] }).setLngLat([place.longitude, place.latitude]).addTo(map)
    })
    if (containerRef.current) layoutLabels(containerRef.current, map.getZoom())
  }, [closed, showClosed])

  // 후기 표식. 줌이 바뀔 때마다 화면에서 가까운 것끼리 다시 묶는다
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const clear = () => {
      for (const marker of reportMarkersRef.current) marker.remove()
      reportMarkersRef.current = []
    }
    if (layer !== "reviews" || !reportSpots || reportSpots.length === 0) {
      clear()
      return
    }
    const draw = () => {
      clear()
      for (const cluster of clusterReportSpots(reportSpots, map.getZoom())) {
        const element = reportMarkerElement(cluster)
        element.addEventListener("click", (event) => {
          event.stopPropagation()
          const target = clusterTarget(cluster)
          if (target) {
            onOpenReportsRef.current?.(target)
            return
          }
          // 서버가 물을 수 있는 반경보다 넓게 퍼진 묶음은 당겨서 푼다
          const lats = cluster.members.map((member) => member.lat)
          const lons = cluster.members.map((member) => member.lon)
          map.fitBounds(
            [
              [Math.min(...lons), Math.min(...lats)],
              [Math.max(...lons), Math.max(...lats)],
            ],
            { padding: 80, maxZoom: 11 },
          )
        })
        reportMarkersRef.current.push(new Marker({ element, anchor: "center" }).setLngLat([cluster.lon, cluster.lat]).addTo(map))
      }
    }
    draw()
    map.on("zoomend", draw)
    return () => {
      map.off("zoomend", draw)
      clear()
    }
  }, [layer, reportSpots])

  // 위치 보기로 옮겨 온 후기의 자리
  const markLat = mark?.lat ?? null
  const markLon = mark?.lon ?? null
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    markMarkerRef.current?.remove()
    markMarkerRef.current = null
    if (markLat === null || markLon === null) return
    const element = document.createElement("div")
    element.className = "report-mark"
    element.setAttribute("role", "img")
    element.setAttribute("aria-label", "후기를 남긴 곳")
    // MapLibre가 표식 자체의 transform으로 자리를 잡으므로 기울인 모양은 안쪽에 그린다
    const pin = document.createElement("span")
    pin.appendChild(cameraSvg())
    element.appendChild(pin)
    markMarkerRef.current = new Marker({ element, anchor: "bottom" }).setLngLat([markLon, markLat]).addTo(map)
  }, [markLat, markLon])

  // 고른 위치 표시
  const pickLat = pick?.lat ?? null
  const pickLon = pick?.lon ?? null
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    pickMarkerRef.current?.remove()
    pickMarkerRef.current = null
    if (pickLat === null || pickLon === null) return
    const element = document.createElement("i")
    element.className = "pick"
    pickMarkerRef.current = new Marker({ element, anchor: "center" }).setLngLat([pickLon, pickLat]).addTo(map)
  }, [pickLat, pickLon])

  // 더 어두운 곳 찾기 모드. 기준 자리에 고리를, 찾은 자리에 목록의 순서를 적은 표식을 찍고 모두 보이게 지도를 맞춘다.
  // 맨 앞이 기준 자리다
  const darkerKey = darker ? [darker.origin, ...darker.places].map((place) => `${place.lat},${place.lon}`).join("|") : ""
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    for (const marker of darkerMarkersRef.current) marker.remove()
    darkerMarkersRef.current = []
    if (!darkerKey) return
    const points = darkerKey.split("|").map((pair) => {
      const [lat, lon] = pair.split(",").map(Number)
      return { lat, lon }
    })
    darkerMarkersRef.current = points.map((point, index) => {
      let element: HTMLElement
      if (index === 0) {
        element = document.createElement("i")
        element.className = "darker-origin"
      } else {
        const button = document.createElement("button")
        button.type = "button"
        button.className = "darker-mark"
        button.textContent = String(index)
        button.setAttribute("aria-label", `${index}번째로 찾은 곳`)
        // 표식을 누른 것이 지도의 빈 곳을 누른 것으로 번지지 않게 한다
        button.addEventListener("click", (event) => {
          event.stopPropagation()
          onSelectDarkerRef.current?.(index - 1)
        })
        element = button
      }
      return new Marker({ element, anchor: "center" }).setLngLat([point.lon, point.lat]).addTo(map)
    })
    if (points.length < 2) {
      map.easeTo({ center: [points[0].lon, points[0].lat] })
      return
    }
    const lats = points.map((point) => point.lat)
    const lons = points.map((point) => point.lon)
    map.fitBounds(
      [
        [Math.min(...lons), Math.min(...lats)],
        [Math.max(...lons), Math.max(...lats)],
      ],
      { padding: { top: 72, right: 48, bottom: darkerCardRoom(map), left: 48 }, maxZoom: 12 },
    )
  }, [darkerKey])

  // 찾은 곳 가운데 고른 것의 표식을 칠한다. 지도는 옮기지 않는다. 당겨 들어가면 다른 찾은 곳이 화면 밖으로 나가서
  // 어디가 얼마나 먼지 견줘 볼 수 없다. 자리의 모습은 로드뷰로 본다
  const darkerSelected = darker?.selected ?? null
  useEffect(() => {
    // 맨 앞의 표식은 기준 자리다
    darkerMarkersRef.current.slice(1).forEach((marker, index) => {
      marker.getElement().classList.toggle("on", index === darkerSelected)
    })
  }, [darkerSelected, darkerKey])

  // 출발 위치 표시. 이동 시간을 어디서부터 재는지 지도에서 보이게 한다
  const originLat = origin?.lat ?? null
  const originLon = origin?.lon ?? null
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    originMarkerRef.current?.remove()
    originMarkerRef.current = null
    if (originLat === null || originLon === null) return
    const element = document.createElement("div")
    element.className = "origin"
    element.setAttribute("role", "img")
    element.setAttribute("aria-label", "출발 위치")
    const dot = document.createElement("i")
    const label = document.createElement("span")
    label.textContent = "출발"
    element.append(dot, label)
    // 점의 가운데가 좌표에 오도록 점 반지름만큼 왼쪽으로 민다
    originMarkerRef.current = new Marker({ element, anchor: "left", offset: [-8, 0] })
      .setLngLat([originLon, originLat])
      .addTo(map)
  }, [originLat, originLon])

  // 검색으로 고른 곳으로 옮긴다
  const focusLat = focus?.lat ?? null
  const focusLon = focus?.lon ?? null
  const focusAt = focus?.at ?? null
  const focusZoom = focus?.zoom ?? SEARCH_ZOOM
  useEffect(() => {
    const map = mapRef.current
    if (!map || focusLat === null || focusLon === null) return
    map.flyTo({ center: [focusLon, focusLat], zoom: Math.max(map.getZoom(), focusZoom) })
    // 같은 곳이라도 `at`이 바뀌면 다시 옮긴다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusLat, focusLon, focusAt])

  // 고른 장소가 화면 밖에 있으면 그쪽으로 옮긴다
  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedKey) return
    const place = places.find((candidate) => placeKey(candidate) === selectedKey)
    if (!place) return
    const position: [number, number] = [place.longitude, place.latitude]
    if (!map.getBounds().contains(position)) map.easeTo({ center: position })
    // 장소 목록이 바뀔 때마다 지도를 옮기지 않도록 고른 장소가 바뀔 때만 본다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey])

  const zoomBy = (delta: number) => mapRef.current?.easeTo({ zoom: mapRef.current.getZoom() + delta })
  // 고른 장소가 있으면 그곳, 없으면 출발지를 가운데에 둔다. 이미 그곳을 보고 있거나 둘 다 없으면 처음 범위로 돌아간다
  const recenter = () => {
    const map = mapRef.current
    if (!map) return
    const place = selectedKey ? places.find((candidate) => placeKey(candidate) === selectedKey) : null
    const target = place ? { lat: place.latitude, lon: place.longitude } : origin
    if (target) {
      const at = map.project([target.lon, target.lat])
      const canvas = map.getContainer()
      const off = Math.hypot(at.x - canvas.clientWidth / 2, at.y - canvas.clientHeight / 2)
      if (off > RECENTER_SLACK || map.getZoom() < SEARCH_ZOOM - 0.1) {
        map.easeTo({ center: [target.lon, target.lat], zoom: Math.max(map.getZoom(), SEARCH_ZOOM), duration: 800 })
        return
      }
    }
    map.fitBounds(START_BOUNDS, { padding: FIT_PADDING })
  }

  return (
    <div className="mapwrap">
      <div ref={containerRef} className="mapcanvas" data-layer={layer} />
      <div className="map-ctl">
        {controls}
        <div className="zoom-btns">
          <button type="button" aria-label="확대" onClick={() => zoomBy(1)}>
            +
          </button>
          <button type="button" aria-label="축소" onClick={() => zoomBy(-1)}>
            −
          </button>
          <button type="button" aria-label="위치 맞추기" onClick={recenter}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <circle cx="12" cy="12" r="6.5" />
              <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
              <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
            </svg>
          </button>
          {onToggleFull ? (
            <button type="button" aria-label={full ? "전체 화면 닫기" : "전체 화면"} onClick={onToggleFull}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path
                  d={full ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"}
                />
              </svg>
            </button>
          ) : null}
        </div>
      </div>
      {children}
    </div>
  )
}
