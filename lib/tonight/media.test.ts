import { describe, expect, it } from "vitest"
import {
  cameraName,
  clip,
  deviceName,
  exposureText,
  fitWithin,
  gearFromShot,
  kindOf,
  matchingGear,
  needsFold,
  shotFromExif,
  shotText,
  suggestedGear,
  takenAtFromExif,
  videoProblem,
  videoTypeOf,
  type GearSet,
} from "./media"

describe("fitWithin", () => {
  it("긴 변을 기준으로 비율을 지켜 줄인다", () => {
    expect(fitWithin(6000, 4000, 2048)).toEqual({ width: 2048, height: 1365 })
    expect(fitWithin(3000, 4000, 480)).toEqual({ width: 360, height: 480 })
  })
  it("이미 작거나 같은 사진은 키우지 않는다", () => {
    expect(fitWithin(2048, 1000, 2048)).toEqual({ width: 2048, height: 1000 })
    expect(fitWithin(300, 200, 480)).toEqual({ width: 300, height: 200 })
  })
})

describe("cameraName", () => {
  it("기종 이름에 제조사가 없으면 앞에 붙인다", () => {
    expect(cameraName("SONY", "ILCE-7M4")).toBe("SONY ILCE-7M4")
  })
  it("이미 있으면 그대로 둔다. 대소문자는 가리지 않는다", () => {
    expect(cameraName("Canon", "Canon EOS R6")).toBe("Canon EOS R6")
    expect(cameraName("Apple", "iPhone 15 Pro")).toBe("Apple iPhone 15 Pro")
    expect(cameraName("samsung", "Samsung Galaxy S24")).toBe("Samsung Galaxy S24")
  })
  it("한쪽만 있으면 있는 것만, 둘 다 없으면 null이다", () => {
    expect(cameraName(null, "SM-S928N")).toBe("SM-S928N")
    expect(cameraName("NIKON", "")).toBe("NIKON")
    expect(cameraName(undefined, undefined)).toBeNull()
  })
  it("40자로 자른다", () => {
    expect(cameraName("A", "B".repeat(60))?.length).toBe(40)
  })
})

describe("clip", () => {
  it("공백을 줄이고 비었으면 null이다", () => {
    expect(clip("  FE 14mm   F1.8 GM ")).toBe("FE 14mm F1.8 GM")
    expect(clip("   ")).toBeNull()
  })
  it("한글도 글자 수로 자른다", () => {
    expect(clip("가".repeat(41))).toBe("가".repeat(40))
  })
})

describe("shotFromExif", () => {
  it("기종, 렌즈, ISO, 셔터, 조리개, 초점 거리를 고르고 위치는 버린다", () => {
    const shot = shotFromExif({
      Make: "SONY",
      Model: "ILCE-7M4",
      LensModel: "FE 14mm F1.8 GM",
      ISO: 3200,
      ExposureTime: 15,
      FNumber: 1.8,
      FocalLength: 14,
      latitude: 37.6,
      longitude: 128.7,
      GPSLatitude: [37, 36, 0],
    })
    expect(shot).toEqual({
      camera: "SONY ILCE-7M4",
      lens: "FE 14mm F1.8 GM",
      iso: 3200,
      exposureSeconds: 15,
      fNumber: 1.8,
      focalLengthMm: 14,
    })
  })
  it("ISO가 배열이거나 ISOSpeedRatings로 와도 읽는다", () => {
    expect(shotFromExif({ ISO: [800, 0] })?.iso).toBe(800)
    expect(shotFromExif({ ISOSpeedRatings: 400 })?.iso).toBe(400)
  })
  it("아무것도 없으면 null이다. 0이나 음수는 모르는 값으로 본다", () => {
    expect(shotFromExif({})).toBeNull()
    expect(shotFromExif({ FNumber: 0, ExposureTime: -1 })).toBeNull()
    expect(shotFromExif(null)).toBeNull()
  })
})

describe("exposureText와 shotText", () => {
  it("1초보다 짧으면 분수로, 길면 초로 쓴다", () => {
    expect(exposureText(1 / 30)).toBe("1/30초")
    expect(exposureText(0.0004)).toBe("1/2500초")
    expect(exposureText(15)).toBe("15초")
    expect(exposureText(2.5)).toBe("2.5초")
  })
  it("아는 칸만 이어 쓴다", () => {
    expect(
      shotText({ camera: "SONY ILCE-7M4", lens: "FE 14mm", iso: 3200, exposureSeconds: 15, fNumber: 1.8, focalLengthMm: 14 }),
    ).toBe("SONY ILCE-7M4 · 14mm · f/1.8 · 15초 · ISO 3200")
    expect(shotText({ camera: null, lens: null, iso: 100, exposureSeconds: null, fNumber: null, focalLengthMm: 6.86 })).toBe(
      "6.9mm · ISO 100",
    )
    expect(shotText(null)).toBe("")
  })
})

describe("suggestedGear와 matchingGear", () => {
  const shot = { camera: "SONY ILCE-7M4", lens: "FE 14mm F1.8 GM", iso: 3200, exposureSeconds: 15, fNumber: 1.8, focalLengthMm: 14 }
  const saved: GearSet[] = [{ gearSetId: 1, name: "폰", body: "Galaxy S24", lens: null, extras: null }]

  it("기종과 렌즈로 묶음을 제안한다", () => {
    expect(suggestedGear(shot, saved)).toEqual({
      name: "SONY ILCE-7M4 + FE 14mm F1.8 GM",
      body: "SONY ILCE-7M4",
      lens: "FE 14mm F1.8 GM",
      extras: null,
    })
  })
  it("렌즈를 모르면 기종만으로 제안하고, 기종을 모르면 제안하지 않는다", () => {
    expect(suggestedGear({ ...shot, lens: null }, [])?.name).toBe("SONY ILCE-7M4")
    expect(suggestedGear({ ...shot, camera: null }, [])).toBeNull()
  })
  it("같은 본체와 렌즈의 묶음이 이미 있으면 제안하지 않고 그 묶음을 찾는다", () => {
    const same: GearSet = { gearSetId: 7, name: "별 사진", body: "sony ilce-7m4", lens: "FE 14mm F1.8 GM", extras: "삼각대" }
    expect(suggestedGear(shot, [same])).toBeNull()
    expect(matchingGear(shot, [...saved, same])?.gearSetId).toBe(7)
    expect(matchingGear(shot, saved)).toBeNull()
  })
})

describe("deviceName와 gearFromShot", () => {
  it("갤럭시의 모델 번호를 기종 이름으로 바꾼다", () => {
    expect(deviceName("samsung SM-G998N")).toBe("Galaxy S21 Ultra")
    expect(deviceName("SM-S928B")).toBe("Galaxy S24 Ultra")
    expect(deviceName("samsung SM-F946N")).toBe("Galaxy Z Fold5")
  })
  it("모르는 번호와 카메라는 그대로 둔다", () => {
    expect(deviceName("samsung SM-A536N")).toBe("samsung SM-A536N")
    expect(deviceName("SONY ILCE-7M4")).toBe("SONY ILCE-7M4")
    expect(deviceName("Canon EOS R6")).toBe("Canon EOS R6")
  })
  it("폰 이름 앞의 제조사는 뺀다", () => {
    expect(deviceName("samsung Galaxy S23 Ultra")).toBe("Galaxy S23 Ultra")
    expect(deviceName("Apple iPhone 15 Pro")).toBe("iPhone 15 Pro")
  })
  it("이전 폰 사진이면 그 폰 이름으로 채운다", () => {
    const shot = { camera: "samsung SM-G998N", lens: null, iso: 800, exposureSeconds: 10, fNumber: 1.8, focalLengthMm: 6.7 }
    expect(gearFromShot(shot)).toEqual({ name: "Galaxy S21 Ultra", body: "Galaxy S21 Ultra", lens: null, extras: null })
  })
  it("렌즈 이름에 기종이 들어 있으면 이름은 기종만 쓴다", () => {
    const shot = { camera: "Apple iPhone 15 Pro", lens: "iPhone 15 Pro back triple camera 6.86mm f/1.78", iso: null, exposureSeconds: null, fNumber: null, focalLengthMm: null }
    expect(gearFromShot(shot)?.name).toBe("iPhone 15 Pro")
    expect(gearFromShot(shot)?.lens).toBe(shot.lens)
  })
  it("기종 이름으로 저장한 묶음도 같은 기종으로 찾는다", () => {
    const shot = { camera: "samsung SM-G998N", lens: null, iso: null, exposureSeconds: null, fNumber: null, focalLengthMm: null }
    const old: GearSet = { gearSetId: 3, name: "이전 폰", body: "Galaxy S21 Ultra", lens: null, extras: null }
    const now: GearSet = { gearSetId: 4, name: "지금 폰", body: "Galaxy S24 Ultra", lens: null, extras: null }
    expect(matchingGear(shot, [now, old])?.gearSetId).toBe(3)
    expect(suggestedGear(shot, [now, old])).toBeNull()
    expect(suggestedGear(shot, [now])?.name).toBe("Galaxy S21 Ultra")
  })
})

describe("videoProblem", () => {
  it("MP4와 MOV를 50MB, 30.5초까지 받는다", () => {
    expect(videoProblem("video/mp4", 50 * 1024 * 1024, 30.5)).toBeNull()
    expect(videoProblem("video/quicktime", 1, null)).toBeNull()
  })
  it("형식, 크기, 길이를 넘으면 까닭을 준다", () => {
    expect(videoProblem("video/webm", 1, 1)).toBe("type")
    expect(videoProblem("video/mp4", 50 * 1024 * 1024 + 1, 1)).toBe("size")
    expect(videoProblem("video/mp4", 1, 30.51)).toBe("long")
  })
  it("길이를 읽지 못했으면 올리기 전에 까닭을 준다", () => {
    expect(videoProblem("video/mp4", 1, Number.NaN)).toBe("noDuration")
    expect(videoProblem("video/mp4", 1, Number.POSITIVE_INFINITY)).toBe("noDuration")
    expect(videoProblem("video/mp4", 1, 0)).toBe("noDuration")
    expect(videoProblem("video/mp4", 1, 0.01)).toBeNull()
  })
})

describe("kindOf와 videoTypeOf", () => {
  it("형식으로, 비었으면 이름으로 가른다", () => {
    expect(kindOf({ type: "image/jpeg", name: "a.jpg" })).toBe("PHOTO")
    expect(kindOf({ type: "video/quicktime", name: "a.mov" })).toBe("VIDEO")
    expect(kindOf({ type: "", name: "IMG_0001.MOV" })).toBe("VIDEO")
    expect(kindOf({ type: "", name: "IMG_0001.HEIC" })).toBe("PHOTO")
    expect(kindOf({ type: "application/pdf", name: "a.pdf" })).toBeNull()
    expect(videoTypeOf({ type: "", name: "IMG_0001.MOV" })).toBe("video/quicktime")
  })
})

describe("needsFold", () => {
  it("세 줄을 넘으면 접는다", () => {
    expect(needsFold("짧은 글")).toBe(false)
    expect(needsFold("하나\n둘\n셋")).toBe(false)
    expect(needsFold("하나\n둘\n셋\n넷")).toBe(true)
    expect(needsFold("가".repeat(121))).toBe(true)
    expect(needsFold("가".repeat(120))).toBe(false)
  })
})

describe("takenAtFromExif", () => {
  it("EXIF의 시각 글자를 그 자리의 시계 그대로 꺼낸다", () => {
    expect(takenAtFromExif({ DateTimeOriginal: "2026:11:28 02:10:33" })).toBe("2026-11-28T02:10")
    expect(takenAtFromExif({ CreateDate: "2026-11-27 21:05:00" })).toBe("2026-11-27T21:05")
  })
  it("exifr가 날짜로 바꿔 준 값은 브라우저 시간대의 시계로 되돌린다", () => {
    expect(takenAtFromExif({ DateTimeOriginal: new Date(2026, 10, 28, 2, 10) })).toBe("2026-11-28T02:10")
  })
  it("없거나 비어 있으면 null이다", () => {
    expect(takenAtFromExif({ DateTimeOriginal: "0000:00:00 00:00:00" })).toBeNull()
    expect(takenAtFromExif({})).toBeNull()
    expect(takenAtFromExif(null)).toBeNull()
    expect(takenAtFromExif({ DateTimeOriginal: new Date(Number.NaN) })).toBeNull()
  })
})
