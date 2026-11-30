import { describe, expect, it } from "vitest"
import {
  clampScale,
  clampView,
  containSize,
  doubleTapScaleFor,
  isZoomed,
  maxScaleFor,
  panView,
  pinchView,
  toggleZoom,
  UNZOOMED,
  wheelFactor,
  zoomAt,
} from "./zoom"

// 휴대폰에서 3:2 가로 사진을 폭 340px 틀에 담은 모습
const frame = { width: 340, height: 300 }
const painted = { width: 340, height: 340 * (2 / 3) }

describe("사진이 그려진 크기", () => {
  it("가로 사진은 틀의 폭에 맞춘다", () => {
    expect(containSize({ width: 3000, height: 2000 }, { width: 340, height: 300 })).toEqual({ width: 340, height: 340 * (2 / 3) })
  })

  it("세로 사진은 틀의 높이에 맞춘다", () => {
    expect(containSize({ width: 2000, height: 3000 }, { width: 340, height: 300 })).toEqual({ width: 200, height: 300 })
  })

  it("원본 크기를 아직 모르면 틀 크기로 둔다", () => {
    expect(containSize({ width: 0, height: 0 }, { width: 340, height: 300 })).toEqual({ width: 340, height: 300 })
  })
})

describe("가장 크게 볼 배율", () => {
  it("원본 크기가 4배보다 크면 원본 크기까지 키운다", () => {
    expect(maxScaleFor({ width: 2048, height: 1365 }, { width: 340, height: 227 })).toBeCloseTo(2048 / 340)
  })

  it("원본 크기가 4배보다 작아도 4배까지는 키운다", () => {
    expect(maxScaleFor({ width: 2048, height: 1365 }, { width: 712, height: 475 })).toBe(4)
  })

  it("원본이 아주 커도 8배에서 멈춘다", () => {
    expect(maxScaleFor({ width: 8000, height: 6000 }, { width: 340, height: 255 })).toBe(8)
  })

  it("원본 크기를 아직 모르면 4배다", () => {
    expect(maxScaleFor({ width: 0, height: 0 }, { width: 340, height: 255 })).toBe(4)
  })
})

describe("두 번 눌렀을 때의 배율", () => {
  it("원본 크기가 넉넉하면 3배다", () => {
    expect(doubleTapScaleFor({ width: 2048, height: 1365 }, { width: 340, height: 227 })).toBe(3)
  })

  it("원본 크기가 3배보다 작으면 원본 크기다", () => {
    expect(doubleTapScaleFor({ width: 1800, height: 1200 }, { width: 712, height: 475 })).toBeCloseTo(1800 / 712)
  })

  it("원본이 작아도 2배까지는 키운다", () => {
    expect(doubleTapScaleFor({ width: 500, height: 333 }, { width: 712, height: 475 })).toBe(2)
  })

  it("원본 크기를 아직 모르면 3배다", () => {
    expect(doubleTapScaleFor({ width: 0, height: 0 }, { width: 340, height: 227 })).toBe(3)
  })
})

describe("배율 가두기", () => {
  it("1배 아래로는 줄지 않는다", () => {
    expect(clampScale(0.5, 4)).toBe(1)
  })

  it("최대 배율을 넘지 않는다", () => {
    expect(clampScale(5, 4)).toBe(4)
    expect(clampScale(4, 4)).toBe(4)
  })

  it("숫자가 아니면 1배다", () => {
    expect(clampScale(Number.NaN, 4)).toBe(1)
  })
})

describe("이동 가두기", () => {
  it("1배에서는 움직이지 않는다", () => {
    expect(clampView({ scale: 1, x: 50, y: -20 }, painted, frame, 4)).toEqual(UNZOOMED)
  })

  it("1배에 아주 가까우면 1배로 친다", () => {
    expect(clampView({ scale: 1.005, x: 3, y: 0 }, painted, frame, 4)).toEqual(UNZOOMED)
  })

  it("사진의 가장자리가 틀 안으로 들어오지 않을 만큼만 움직인다", () => {
    // 2배면 폭 680px. 틀 340px보다 340px 넓으니 양쪽으로 170px씩 움직일 수 있다
    expect(clampView({ scale: 2, x: 500, y: 0 }, painted, frame, 4).x).toBe(170)
    expect(clampView({ scale: 2, x: -500, y: 0 }, painted, frame, 4).x).toBe(-170)
    expect(clampView({ scale: 2, x: 170, y: 0 }, painted, frame, 4).x).toBe(170)
  })

  it("확대해도 틀보다 작은 쪽은 가운데에 둔다", () => {
    // 높이 227px의 1.2배는 272px로 틀 300px보다 작다
    expect(clampView({ scale: 1.2, x: 0, y: 40 }, painted, frame, 4).y).toBe(0)
  })

  it("최대 배율을 넘으면 최대 배율로 줄이고 그 배율로 가둔다", () => {
    const view = clampView({ scale: 10, x: 2000, y: 0 }, painted, frame, 4)
    expect(view.scale).toBe(4)
    expect(view.x).toBe((340 * 4 - 340) / 2)
  })
})

describe("누른 자리를 기준으로 확대", () => {
  it("가운데를 기준으로 하면 움직이지 않는다", () => {
    expect(zoomAt(UNZOOMED, 2, { x: 0, y: 0 }, painted, frame, 4)).toEqual({ scale: 2, x: 0, y: 0 })
  })

  it("누른 자리 아래의 사진 자리가 그대로 남는다", () => {
    const anchor = { x: 100, y: 20 }
    const view = zoomAt(UNZOOMED, 2, anchor, painted, frame, 4)
    // 1배에서 (100, 20)에 있던 사진 자리는 2배에서 view + 2 * (100, 20)에 그려진다
    expect(view.x + 2 * anchor.x).toBeCloseTo(anchor.x)
    expect(view.y + 2 * anchor.y).toBeCloseTo(anchor.y)
  })

  it("가장자리를 기준으로 키워도 틀 밖으로 빠져나가지 않는다", () => {
    const view = zoomAt(UNZOOMED, 4, { x: 170, y: 0 }, painted, frame, 4)
    expect(view.x).toBe(-(340 * 4 - 340) / 2)
  })

  it("1배 아래로 줄이면 1배로 돌아간다", () => {
    expect(zoomAt({ scale: 2, x: 100, y: 0 }, 0.5, { x: 0, y: 0 }, painted, frame, 4)).toEqual(UNZOOMED)
  })
})

describe("두 손가락", () => {
  it("벌린 만큼 커지고 처음 가운데 아래의 자리가 손가락을 따라간다", () => {
    const view = pinchView(
      UNZOOMED,
      { center: { x: 40, y: 0 }, distance: 100 },
      { center: { x: 60, y: 0 }, distance: 200 },
      painted,
      frame,
      4,
    )
    expect(view.scale).toBe(2)
    expect(view.x + 2 * 40).toBeCloseTo(60)
  })

  it("오므리면 1배에서 멈춘다", () => {
    const view = pinchView({ scale: 2, x: 50, y: 0 }, { center: { x: 0, y: 0 }, distance: 200 }, { center: { x: 0, y: 0 }, distance: 50 }, painted, frame, 4)
    expect(view).toEqual(UNZOOMED)
  })

  it("거리가 0이어도 무너지지 않는다", () => {
    const view = pinchView(UNZOOMED, { center: { x: 0, y: 0 }, distance: 0 }, { center: { x: 0, y: 0 }, distance: 3 }, painted, frame, 4)
    expect(view.scale).toBe(3)
  })
})

describe("끌어서 옮기기", () => {
  it("끈 만큼 움직인다", () => {
    expect(panView({ scale: 2, x: 0, y: 0 }, -60, 0, painted, frame, 4)).toEqual({ scale: 2, x: -60, y: 0 })
  })

  it("1배에서는 움직이지 않는다", () => {
    expect(panView(UNZOOMED, -60, 30, painted, frame, 4)).toEqual(UNZOOMED)
  })
})

describe("두 번 누르기", () => {
  it("1배면 정한 배율로 키운다", () => {
    expect(toggleZoom(UNZOOMED, 3, { x: 0, y: 0 }, painted, frame, 4)).toEqual({ scale: 3, x: 0, y: 0 })
  })

  it("확대해 있으면 1배로 돌아간다", () => {
    expect(toggleZoom({ scale: 1.5, x: 10, y: 0 }, 3, { x: 0, y: 0 }, painted, frame, 4)).toEqual(UNZOOMED)
  })

  it("확대했는지는 1배와의 차이로 본다", () => {
    expect(isZoomed({ scale: 1.009, x: 0, y: 0 })).toBe(false)
    expect(isZoomed({ scale: 1.01, x: 0, y: 0 })).toBe(true)
  })
})

describe("휠", () => {
  it("올리면 커지고 내리면 작아진다", () => {
    expect(wheelFactor(-100)).toBeGreaterThan(1)
    expect(wheelFactor(100)).toBeLessThan(1)
    expect(wheelFactor(0)).toBe(1)
  })

  it("한 번에 크게 굴려도 정한 만큼만 바뀐다", () => {
    expect(wheelFactor(-5000)).toBe(wheelFactor(-500))
    expect(wheelFactor(5000)).toBe(wheelFactor(500))
  })
})
