import { describe, expect, it } from "vitest"

import { VideoStructureError, scrubMoov, stripVideoLocation } from "./video-location"

// 상자 하나를 만든다. 이름은 Latin-1 네 글자(©는 0xA9)
function box(type: string, ...payload: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const length = payload.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(8 + length)
  new DataView(out.buffer).setUint32(0, 8 + length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  let offset = 8
  for (const part of payload) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function bytes(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(text, (c) => c.charCodeAt(0))
}

function u32(...values: number[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(values.length * 4)
  values.forEach((v, i) => new DataView(out.buffer).setUint32(i * 4, v))
  return out
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0))
  let offset = 0
  for (const p of parts) {
    out.set(p, offset)
    offset += p.length
  }
  return out
}

function text(data: Uint8Array): string {
  return String.fromCharCode(...data)
}

const SEOUL = "+37.5665+126.9780+038.000/"
const ftyp = box("ftyp", bytes("qt  "), u32(0), bytes("qt  "))
const mvhd = box("mvhd", new Uint8Array(100).fill(7))
const mdat = box("mdat", new Uint8Array(64).fill(0x55))

// 아이폰의 moov/meta: hdlr(mdta), keys, ilst. 위치는 두 번째 키다
function appleMeta(): Uint8Array<ArrayBuffer> {
  const key = (name: string) => concat(u32(8 + name.length), bytes("mdta"), bytes(name))
  const keys = box("keys", u32(0, 3), key("com.apple.quicktime.make"),
    key("com.apple.quicktime.location.ISO6709"), key("com.apple.quicktime.location.accuracy.horizontal"))
  const value = (index: number, data: string) => concat(u32(8 + 16 + data.length, index), box("data", u32(1, 0), bytes(data)))
  const ilst = box("ilst", value(1, "Apple"), value(2, SEOUL), value(3, "4.7"))
  return box("meta", box("hdlr", new Uint8Array(25)), keys, ilst)
}

async function blobText(blob: Blob): Promise<string> {
  return text(new Uint8Array(await blob.arrayBuffer()))
}

describe("scrubMoov", () => {
  it("udta의 ©xyz를 같은 크기의 free로 바꾼다", () => {
    const moov = box("moov", mvhd, box("udta", box("©xyz", u32(0x001215c7), bytes(SEOUL))))
    const before = moov.length

    expect(scrubMoov(moov)).toBe(1)

    expect(moov.length).toBe(before)
    expect(text(moov)).not.toContain(SEOUL)
    expect(text(moov)).toContain("free")
    // 다른 상자는 그대로다
    expect(moov.slice(8, 8 + mvhd.length)).toEqual(mvhd)
  })

  it("트랙의 udta와 3GPP loci, XMP도 지운다", () => {
    const moov = box("moov", mvhd, box("trak", box("tkhd", new Uint8Array(20)),
      box("udta", box("loci", bytes("Seoul" + SEOUL)), box("XMP_", bytes("<exif:GPSLatitude>37</exif:GPSLatitude>")))))

    expect(scrubMoov(moov)).toBe(2)
    expect(text(moov)).not.toContain("Seoul")
    expect(text(moov)).not.toContain("GPSLatitude")
  })

  it("아이폰 meta의 위치 키 값만 지우고 기종은 남긴다", () => {
    const moov = box("moov", mvhd, appleMeta())

    expect(scrubMoov(moov)).toBe(2)
    expect(text(moov)).not.toContain(SEOUL)
    expect(text(moov)).not.toContain("4.7")
    expect(text(moov)).toContain("Apple")
  })

  it("버전과 플래그로 시작하는 ISO meta의 ilst ©xyz도 지운다", () => {
    const item = box("©xyz", box("data", u32(1, 0), bytes(SEOUL)))
    const moov = box("moov", box("udta", box("meta", u32(0), box("hdlr", new Uint8Array(25)), box("ilst", item))))

    expect(scrubMoov(moov)).toBe(1)
    expect(text(moov)).not.toContain(SEOUL)
  })

  it("위치가 없으면 아무것도 바꾸지 않는다", () => {
    const moov = box("moov", mvhd, box("udta", box("©nam", bytes("밤하늘"))))
    const copy = moov.slice()

    expect(scrubMoov(moov)).toBe(0)
    expect(moov).toEqual(copy)
  })

  it("크기가 범위를 넘는 상자는 오류다", () => {
    const moov = box("moov", box("udta", bytes("1234")))
    new DataView(moov.buffer).setUint32(8, 999)

    expect(() => scrubMoov(moov)).toThrow(VideoStructureError)
  })
})

describe("stripVideoLocation", () => {
  it("영상 데이터 뒤에 moov가 있어도 위치를 지우고 길이와 영상 데이터는 그대로 둔다", async () => {
    const moov = box("moov", mvhd, box("udta", box("©xyz", u32(0), bytes(SEOUL))))
    const file = new Blob([ftyp, mdat, moov], { type: "video/quicktime" })

    const out = await stripVideoLocation(file)

    expect(out.size).toBe(file.size)
    expect(out.type).toBe("video/quicktime")
    const all = await blobText(out)
    expect(all).not.toContain(SEOUL)
    expect(all.slice(ftyp.length, ftyp.length + mdat.length)).toBe(text(mdat))
  })

  it("64비트 크기의 mdat을 건너뛴다", async () => {
    const big = concat(u32(1), bytes("mdat"), u32(0, 16 + 32), new Uint8Array(32).fill(0x33))
    const moov = box("moov", appleMeta())
    const out = await stripVideoLocation(new Blob([ftyp, big, moov]))

    expect(await blobText(out)).not.toContain(SEOUL)
  })

  it("지울 것이 없으면 받은 파일을 그대로 돌려준다", async () => {
    const file = new Blob([ftyp, box("moov", mvhd), mdat], { type: "video/mp4" })

    expect(await stripVideoLocation(file)).toBe(file)
  })

  it("moov가 없거나 크기가 파일을 넘으면 오류다", async () => {
    await expect(stripVideoLocation(new Blob([ftyp, mdat]))).rejects.toThrow(VideoStructureError)
    const broken = box("moov", mvhd)
    new DataView(broken.buffer).setUint32(0, broken.length + 100)
    await expect(stripVideoLocation(new Blob([ftyp, broken]))).rejects.toThrow(VideoStructureError)
  })
})
