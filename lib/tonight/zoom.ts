/**
 * 큰 사진 보기의 확대와 이동 계산. 화면 요소는 모르고 크기와 좌표만 다룬다.
 *
 * 좌표는 모두 틀(사진 한 칸)의 가운데를 원점으로 한 px이다. 사진은 틀 가운데에 `object-fit: contain`으로 놓이고,
 * 그 위에 `translate(x, y) scale(scale)`을 가운데 기준으로 건다.
 */

export interface Size {
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

export interface ZoomView {
  scale: number
  x: number
  y: number
}

export const UNZOOMED: ZoomView = { scale: 1, x: 0, y: 0 }

/**
 * 배율의 기준은 사진 보기 라이브러리 PhotoSwipe v5를 따른다(src/js/slide/zoom-level.js의 `_getMax`, `_getSecondary`).
 * 가장 크게는 1배의 4배와 원본 크기(원본 한 픽셀이 CSS 한 픽셀) 중 큰 쪽, 두 번 누르면 1배의 3배와 원본 크기 중 작은 쪽이다.
 * 올린 사진은 긴 변 2048px이라(`PHOTO_LONG_EDGE`) 휴대폰(폭 약 340px)에서는 원본 크기가 약 6배여서 그만큼 키우고,
 * PC(폭 약 710px)에서는 원본 크기가 약 2.9배라 4배까지 키운다. 그 사이는 원본 픽셀을 조금 늘려 그리지만 별을 찾아보기에는 낫다.
 * 원본이 아주 큰 사진이 들어와도 끝없이 커지지 않게 8배에서 멈춘다. 이 값은 정책이다.
 */
export const BASE_MAX_SCALE = 4
export const MAX_MAX_SCALE = 8
/** 두 번 눌렀을 때 가는 배율의 위. 원본 크기가 이보다 작으면 원본 크기로 간다 */
export const DOUBLE_TAP_SCALE = 3
/** 두 번 눌렀을 때 가는 배율의 아래. 원본이 작은 사진도 눌렀다는 것이 보일 만큼은 키운다 */
export const MIN_DOUBLE_TAP_SCALE = 2
/** +, - 키 한 번에 바뀌는 배율 */
export const KEY_STEP = 1.5
/** 1배로 본다고 여기는 오차. 손가락을 놓을 때 생기는 1.001배 같은 값을 1배로 친다 */
const UNZOOMED_EPSILON = 0.01

/** 틀(box) 안에 `object-fit: contain`으로 그려진 사진의 크기 */
export function containSize(natural: Size, box: Size): Size {
  if (natural.width <= 0 || natural.height <= 0 || box.width <= 0 || box.height <= 0) return { width: box.width, height: box.height }
  const ratio = Math.min(box.width / natural.width, box.height / natural.height)
  return { width: natural.width * ratio, height: natural.height * ratio }
}

/** 원본 크기가 1배의 몇 배인지. `painted`는 1배일 때 그려진 사진의 크기다. 원본을 아직 받지 못했으면 null */
function originalRatio(natural: Size, painted: Size): number | null {
  if (natural.width <= 0 || painted.width <= 0) return null
  return natural.width / painted.width
}

/** 가장 크게 볼 배율 */
export function maxScaleFor(natural: Size, painted: Size): number {
  const ratio = originalRatio(natural, painted) ?? BASE_MAX_SCALE
  return Math.min(MAX_MAX_SCALE, Math.max(BASE_MAX_SCALE, ratio))
}

/** 두 번 눌렀을 때 가는 배율 */
export function doubleTapScaleFor(natural: Size, painted: Size): number {
  const ratio = originalRatio(natural, painted) ?? DOUBLE_TAP_SCALE
  return Math.min(DOUBLE_TAP_SCALE, Math.max(MIN_DOUBLE_TAP_SCALE, ratio))
}

/** 배율을 1배와 최대 배율 사이로 가둔다 */
export function clampScale(scale: number, max: number): number {
  if (!Number.isFinite(scale)) return 1
  return Math.min(Math.max(1, max), Math.max(1, scale))
}

/**
 * 사진이 틀 밖으로 빠져나가지 않게 이동을 가둔다. 확대한 사진이 틀보다 크면 가장자리가 틀 안으로 들어오지 않을 만큼만
 * 움직이고, 틀보다 작은 쪽(세로 사진의 가로 같은)은 가운데에 둔다
 */
export function clampView(view: ZoomView, painted: Size, frame: Size, max: number): ZoomView {
  const scale = clampScale(view.scale, max)
  if (scale - 1 < UNZOOMED_EPSILON) return UNZOOMED
  const room = (content: number, space: number) => Math.max(0, (content * scale - space) / 2)
  const roomX = room(painted.width, frame.width)
  const roomY = room(painted.height, frame.height)
  const clamp = (value: number, limit: number) => (limit === 0 ? 0 : Math.min(limit, Math.max(-limit, value)))
  return { scale, x: clamp(view.x, roomX), y: clamp(view.y, roomY) }
}

/** `anchor`(틀 가운데 기준 좌표) 아래의 사진 자리가 그대로 남도록 배율을 바꾼다 */
export function zoomAt(view: ZoomView, nextScale: number, anchor: Point, painted: Size, frame: Size, max: number): ZoomView {
  const scale = clampScale(nextScale, max)
  const ratio = scale / view.scale
  return clampView(
    { scale, x: anchor.x - (anchor.x - view.x) * ratio, y: anchor.y - (anchor.y - view.y) * ratio },
    painted,
    frame,
    max,
  )
}

/**
 * 두 손가락으로 벌리고 옮기는 동안의 모습. 손가락을 댈 때의 모습(`start`)과 두 손가락의 가운데, 거리를 기준으로,
 * 처음 가운데 아래의 사진 자리가 지금 가운데를 따라가게 한다
 */
export function pinchView(
  start: ZoomView,
  from: { center: Point; distance: number },
  now: { center: Point; distance: number },
  painted: Size,
  frame: Size,
  max: number,
): ZoomView {
  const scale = clampScale(start.scale * (now.distance / Math.max(1, from.distance)), max)
  const ratio = scale / start.scale
  return clampView(
    { scale, x: now.center.x - (from.center.x - start.x) * ratio, y: now.center.y - (from.center.y - start.y) * ratio },
    painted,
    frame,
    max,
  )
}

/** 한 손가락(또는 마우스)으로 끄는 동안의 모습 */
export function panView(start: ZoomView, dx: number, dy: number, painted: Size, frame: Size, max: number): ZoomView {
  return clampView({ scale: start.scale, x: start.x + dx, y: start.y + dy }, painted, frame, max)
}

/** 두 번 눌렀을 때: 1배면 누른 자리를 기준으로 키우고, 확대해 있으면 1배로 돌아간다 */
export function toggleZoom(view: ZoomView, target: number, anchor: Point, painted: Size, frame: Size, max: number): ZoomView {
  if (isZoomed(view)) return UNZOOMED
  return zoomAt(view, target, anchor, painted, frame, max)
}

/** 휠 한 번이 바꾸는 배율. 휠을 올리면(`deltaY` < 0) 커진다. 트랙패드의 작은 값에도 부드럽게 따라가도록 지수로 둔다 */
export function wheelFactor(deltaY: number): number {
  return Math.exp(-Math.max(-500, Math.min(500, deltaY)) * 0.002)
}

export function isZoomed(view: ZoomView): boolean {
  return view.scale - 1 >= UNZOOMED_EPSILON
}
