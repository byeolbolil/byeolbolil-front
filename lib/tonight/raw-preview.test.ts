import { describe, expect, it } from "vitest"
import { kindOf } from "./media"
import { bytesSource, findRawPreviews, isRawFile, orientationTransform, readJpegHeader, type JpegPreview } from "./raw-preview"

// 합성 TIFF를 쓰는 작은 도우미. 값이 4바이트를 넘으면 IFD 바로 뒤에 둔다
type Value = number[] | string | Uint8Array
type Field = [tag: number, type: number, value: Value]

class Writer {
  bytes: number[] = []
  constructor(readonly little = true) {}
  get pos() {
    return this.bytes.length
  }
  raw(data: ArrayLike<number>) {
    for (let i = 0; i < data.length; i++) this.bytes.push(data[i])
  }
  u16(value: number) {
    this.raw(this.little ? [value & 0xff, value >> 8] : [value >> 8, value & 0xff])
  }
  u32(value: number) {
    const b = [value >>> 24, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]
    this.raw(this.little ? b.reverse() : b)
  }
  align() {
    if (this.pos % 2) this.bytes.push(0)
  }
  patch32(at: number, value: number) {
    const b = [value >>> 24, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]
    const ordered = this.little ? b.reverse() : b
    ordered.forEach((byte, i) => (this.bytes[at + i] = byte))
  }
  /** 데이터를 붙이고 그 자리를 준다 */
  blob(data: ArrayLike<number>) {
    this.align()
    const at = this.pos
    this.raw(data)
    return at
  }
  encode(type: number, value: Value): { count: number; bytes: number[] } {
    const w = new Writer(this.little)
    if (type === 2) {
      const text = `${value as string}\0`
      w.raw(Array.from(text, (c) => c.charCodeAt(0)))
      return { count: text.length, bytes: w.bytes }
    }
    if (type === 7) return { count: (value as Uint8Array).length, bytes: Array.from(value as Uint8Array) }
    const numbers = value as number[]
    if (type === 3) numbers.forEach((n) => w.u16(n))
    else if (type === 5) numbers.forEach((n) => w.u32(n))
    else numbers.forEach((n) => w.u32(n))
    return { count: type === 5 ? numbers.length / 2 : numbers.length, bytes: w.bytes }
  }
  ifd(fields: Field[], next = 0): number {
    this.align()
    const start = this.pos
    const sorted = [...fields].sort((a, b) => a[0] - b[0])
    let overflowAt = start + 2 + sorted.length * 12 + 4
    const overflow: number[] = []
    this.u16(sorted.length)
    for (const [tag, type, value] of sorted) {
      const { count, bytes } = this.encode(type, value)
      this.u16(tag)
      this.u16(type)
      this.u32(count)
      if (bytes.length <= 4) this.raw([...bytes, 0, 0, 0, 0].slice(0, 4))
      else {
        this.u32(overflowAt + overflow.length)
        overflow.push(...bytes)
        if (overflow.length % 2) overflow.push(0)
      }
    }
    overflowAt = 0
    this.u32(next)
    this.raw(overflow)
    return start
  }
}

/** TIFF 머리를 쓰고 IFD0 자리를 나중에 채운다 */
function tiffHeader(magic = 42, little = true) {
  const w = new Writer(little)
  w.raw(little ? [0x49, 0x49] : [0x4d, 0x4d])
  w.u16(magic)
  w.u32(0)
  return w
}

/** 머리만 제대로 된 작은 JPEG. 풀리지는 않지만 표식 구조는 진짜와 같다 */
function jpeg({
  width,
  height,
  sof = 0xc0,
  precision = 8,
  orientation,
  nested,
}: {
  width: number
  height: number
  sof?: number
  precision?: number
  orientation?: number
  nested?: Uint8Array
}): Uint8Array {
  const out: number[] = [0xff, 0xd8]
  const segment = (marker: number, body: number[]) => out.push(0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 0xff, ...body)
  if (orientation) {
    const t = tiffHeader()
    t.patch32(4, t.ifd([[0x0112, 3, [orientation]]]))
    segment(0xe1, [...Array.from("Exif\0\0", (c) => c.charCodeAt(0)), ...t.bytes])
  }
  // 휴대폰 사진처럼 APP1 안에 작은 JPEG를 하나 더 넣을 수 있다. 훑을 때 이것을 따로 세면 안 된다
  if (nested) segment(0xe2, Array.from(nested))
  segment(0xdb, new Array(65).fill(1))
  segment(sof, [precision, height >> 8, height & 0xff, width >> 8, width & 0xff, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1])
  segment(0xc4, new Array(20).fill(0))
  segment(0xda, [3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3f, 0])
  // 압축 데이터 안의 FF는 00이나 RST가 뒤따른다
  out.push(0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56, 0x78)
  out.push(0xff, 0xd9)
  return new Uint8Array(out)
}

const preview = (found: Awaited<ReturnType<typeof findRawPreviews>>, i = 0) => found.previews[i] as JpegPreview

describe("findRawPreviews", () => {
  it("갤럭시 DNG: IFD0의 무손실 JPEG(RAW 데이터)는 건너뛰고 SubIFD의 원본 크기 미리보기를 고른다", async () => {
    // 갤럭시 S23 Ultra DNG(raw.pixls.us 표본)의 짜임: IFD0은 무손실 JPEG(SOF3) 12비트 LinearRaw, 압축 7 한 조각.
    // SubIFD0은 NewSubFileType 1, 압축 7, YCbCr의 8비트 JPEG이고 그 JPEG의 EXIF에 방향이 있다
    const w = tiffHeader()
    const shown = jpeg({ width: 3648, height: 2736, orientation: 6 })
    const shownAt = w.blob(shown)
    const rawData = jpeg({ width: 3648, height: 2736, sof: 0xc3, precision: 12 })
    const rawAt = w.blob(rawData)
    const sub = w.ifd([
      [0x00fe, 4, [1]],
      [0x0100, 4, [3648]],
      [0x0101, 4, [2736]],
      [0x0103, 3, [7]],
      [0x0106, 3, [6]],
      [0x0111, 4, [shownAt]],
      [0x0115, 3, [3]],
      [0x0117, 4, [shown.length]],
    ])
    const ifd0 = w.ifd([
      [0x00fe, 4, [0]],
      [0x0100, 4, [3648]],
      [0x0101, 4, [2736]],
      [0x0103, 3, [7]],
      [0x0106, 3, [34892]],
      [0x010f, 2, "samsung"],
      [0x0110, 2, "Galaxy S23 Ultra"],
      [0x0111, 4, [rawAt]],
      [0x0112, 3, [6]],
      [0x0117, 4, [rawData.length]],
      [0x014a, 4, [sub]],
    ])
    w.patch32(4, ifd0)
    const found = await findRawPreviews(bytesSource(new Uint8Array(w.bytes)))
    expect(found.orientation).toBe(6)
    expect(found.previews).toHaveLength(1)
    expect(preview(found)).toEqual({
      kind: "jpeg",
      offset: shownAt,
      length: shown.length,
      width: 3648,
      height: 2736,
      hasOrientation: true,
    })
  })

  it("NEF처럼 JPEGInterchangeFormat이 여러 IFD에 있으면 큰 것부터 늘어놓는다", async () => {
    const w = tiffHeader()
    const small = jpeg({ width: 160, height: 120 })
    const big = jpeg({ width: 6000, height: 4000 })
    const smallAt = w.blob(small)
    const bigAt = w.blob(big)
    const sub = w.ifd([
      [0x0201, 4, [bigAt]],
      [0x0202, 4, [big.length]],
    ])
    const ifd1 = w.ifd([
      [0x0201, 4, [smallAt]],
      [0x0202, 4, [small.length]],
    ])
    const ifd0 = w.ifd([
      [0x0112, 3, [8]],
      [0x014a, 4, [sub]],
    ], ifd1)
    w.patch32(4, ifd0)
    const found = await findRawPreviews(bytesSource(new Uint8Array(w.bytes)))
    expect(found.previews.map((p) => [p.width, p.height])).toEqual([
      [6000, 4000],
      [160, 120],
    ])
    expect(preview(found).hasOrientation).toBe(false)
    expect(found.orientation).toBe(8)
  })

  it("빅 엔디언(MM)도 읽는다", async () => {
    const w = tiffHeader(42, false)
    const big = jpeg({ width: 2048, height: 1536 })
    const at = w.blob(big)
    w.patch32(4, w.ifd([
      [0x0201, 4, [at]],
      [0x0202, 4, [big.length]],
    ]))
    const found = await findRawPreviews(bytesSource(new Uint8Array(w.bytes)))
    expect(preview(found)).toMatchObject({ offset: at, width: 2048 })
  })

  it("RW2의 JpgFromRaw(0x002E)를 읽는다", async () => {
    const w = tiffHeader(0x55)
    const big = jpeg({ width: 1920, height: 1440 })
    w.patch32(4, w.ifd([[0x002e, 7, big]]))
    const found = await findRawPreviews(bytesSource(new Uint8Array(w.bytes)))
    expect(preview(found)).toMatchObject({ width: 1920, height: 1440, length: big.length })
  })

  it("옛 갤럭시처럼 8비트 RGB 무압축 썸네일만 있으면 그것을 쓴다", async () => {
    const w = tiffHeader()
    const pixels = new Uint8Array(4 * 2 * 3).map((_, i) => i * 10)
    const at = w.blob(pixels)
    const sub = w.ifd([
      [0x00fe, 4, [1]],
      [0x0100, 4, [4]],
      [0x0101, 4, [2]],
      [0x0102, 3, [8, 8, 8]],
      [0x0103, 3, [1]],
      [0x0106, 3, [2]],
      [0x0111, 4, [at]],
      [0x0115, 3, [3]],
      [0x0117, 4, [pixels.length]],
    ])
    w.patch32(4, w.ifd([
      [0x0103, 3, [1]],
      [0x0106, 3, [32803]],
      [0x0102, 3, [16]],
      [0x0115, 3, [1]],
      [0x014a, 4, [sub]],
    ]))
    const found = await findRawPreviews(bytesSource(new Uint8Array(w.bytes)))
    expect(found.previews).toEqual([{ kind: "rgb", strips: [{ offset: at, length: 24 }], width: 4, height: 2 }])
  })

  it("크기가 맞지 않는 무압축 썸네일(S10의 12비트 YCbCr 같은)과 무손실 JPEG만 있으면 미리보기가 없다", async () => {
    const w = tiffHeader()
    const rawData = jpeg({ width: 4000, height: 3000, sof: 0xc3, precision: 14 })
    const rawAt = w.blob(rawData)
    const thumb = new Uint8Array(504 * 378 * 1.5)
    const thumbAt = w.blob(thumb)
    const sub = w.ifd([
      [0x0100, 4, [504]],
      [0x0101, 4, [378]],
      [0x0102, 3, [12]],
      [0x0103, 3, [1]],
      [0x0106, 3, [6]],
      [0x0111, 4, [thumbAt]],
      [0x0115, 3, [3]],
      [0x0117, 4, [thumb.length]],
    ])
    w.patch32(4, w.ifd([
      [0x0103, 3, [7]],
      [0x0111, 4, [rawAt]],
      [0x0117, 4, [rawData.length]],
      [0x014a, 4, [sub]],
    ]))
    const found = await findRawPreviews(bytesSource(new Uint8Array(w.bytes)))
    expect(found.previews).toEqual([])
  })

  it("TIFF가 아니면(CR3 같은) 파일을 훑어 JPEG를 찾는다. APP 안의 작은 JPEG는 따로 세지 않고, 1MB 경계를 넘어도 찾는다", async () => {
    const outer = jpeg({ width: 6000, height: 4000, nested: jpeg({ width: 160, height: 120 }) })
    const second = jpeg({ width: 1620, height: 1080 })
    const filler = new Uint8Array(1024 * 1024 - 10).fill(0x11)
    filler[100] = 0xff
    filler[101] = 0xd8
    filler[102] = 0xff
    const parts = [Uint8Array.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x63, 0x72, 0x78, 0x20]), second, filler, outer, new Uint8Array(50)]
    const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
    let at = 0
    const starts: number[] = []
    for (const part of parts) {
      starts.push(at)
      bytes.set(part, at)
      at += part.length
    }
    const found = await findRawPreviews(bytesSource(bytes))
    expect(found.previews.map((p) => [p.width, p.height])).toEqual([
      [6000, 4000],
      [1620, 1080],
    ])
    expect(preview(found)).toMatchObject({ offset: starts[3], length: outer.length })
    expect(preview(found, 1)).toMatchObject({ offset: starts[1], length: second.length })
    expect(found.orientation).toBe(1)
  })

  it("RAF 머리의 JPEG 자리를 읽는다", async () => {
    const big = jpeg({ width: 1920, height: 1280 })
    const bytes = new Uint8Array(200 + big.length)
    bytes.set(Array.from("FUJIFILMCCD-RAW 0201", (c) => c.charCodeAt(0)), 0)
    const view = new DataView(bytes.buffer)
    view.setUint32(84, 200)
    view.setUint32(88, big.length)
    bytes.set(big, 200)
    const found = await findRawPreviews(bytesSource(bytes))
    expect(preview(found)).toMatchObject({ offset: 200, length: big.length, width: 1920 })
  })

  it("깨진 파일이면 미리보기가 없다", async () => {
    expect((await findRawPreviews(bytesSource(new Uint8Array(0)))).previews).toEqual([])
    expect((await findRawPreviews(bytesSource(Uint8Array.from([0x49, 0x49, 42, 0, 0xff, 0xff, 0xff, 0x7f])))).previews).toEqual([])
  })
})

describe("readJpegHeader", () => {
  it("8비트 기본·점진 JPEG만 풀 수 있다고 본다", async () => {
    expect(await readJpegHeader(bytesSource(jpeg({ width: 10, height: 20 })), 0)).toMatchObject({ width: 10, height: 20, decodable: true })
    expect(await readJpegHeader(bytesSource(jpeg({ width: 10, height: 20, sof: 0xc2 })), 0)).toMatchObject({ decodable: true })
    expect(await readJpegHeader(bytesSource(jpeg({ width: 10, height: 20, sof: 0xc3, precision: 12 })), 0)).toMatchObject({ decodable: false })
    expect(await readJpegHeader(bytesSource(jpeg({ width: 10, height: 20, precision: 12, sof: 0xc1 })), 0)).toMatchObject({ decodable: false })
    expect(await readJpegHeader(bytesSource(Uint8Array.from([0xff, 0xd8, 0x00])), 0)).toBeNull()
  })

  it("EXIF의 방향이 1이 아닐 때만 방향이 있다고 본다", async () => {
    expect((await readJpegHeader(bytesSource(jpeg({ width: 4, height: 4, orientation: 6 })), 0))?.hasOrientation).toBe(true)
    expect((await readJpegHeader(bytesSource(jpeg({ width: 4, height: 4, orientation: 1 })), 0))?.hasOrientation).toBe(false)
    expect((await readJpegHeader(bytesSource(jpeg({ width: 4, height: 4 })), 0))?.hasOrientation).toBe(false)
  })
})

describe("orientationTransform", () => {
  const apply = (m: number[], x: number, y: number) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]

  it("그림의 왼쪽 위 모서리를 방향에 맞는 자리로 보낸다", () => {
    // 4x2 그림. 6은 시계 방향 90도라 2x4 캔버스의 오른쪽 위로, 8은 왼쪽 아래로, 3은 오른쪽 아래로 간다
    expect(apply(orientationTransform(1, 4, 2), 0, 0)).toEqual([0, 0])
    expect(apply(orientationTransform(6, 4, 2), 0, 0)).toEqual([2, 0])
    expect(apply(orientationTransform(6, 4, 2), 4, 0)).toEqual([2, 4])
    expect(apply(orientationTransform(8, 4, 2), 0, 0)).toEqual([0, 4])
    expect(apply(orientationTransform(3, 4, 2), 0, 0)).toEqual([4, 2])
    expect(apply(orientationTransform(2, 4, 2), 0, 0)).toEqual([4, 0])
  })
})

describe("RAW 파일 가르기", () => {
  it("확장자나 형식으로 RAW를 알아보고 사진으로 받는다", () => {
    for (const name of ["20231227_172938.dng", "IMG_0001.CR2", "IMG_0001.CR3", "DSC_0001.NEF", "DSC01234.ARW", "DSCF0001.RAF", "P1010001.ORF", "P1010001.RW2"]) {
      expect(isRawFile({ type: "", name })).toBe(true)
      expect(kindOf({ type: "", name })).toBe("PHOTO")
      expect(kindOf({ type: "application/octet-stream", name })).toBe("PHOTO")
    }
    expect(isRawFile({ type: "image/x-adobe-dng", name: "photo" })).toBe(true)
    expect(kindOf({ type: "image/x-adobe-dng", name: "photo" })).toBe("PHOTO")
    expect(isRawFile({ type: "image/jpeg", name: "a.jpg" })).toBe(false)
    expect(kindOf({ type: "application/octet-stream", name: "a.tif" })).toBeNull()
  })
})
