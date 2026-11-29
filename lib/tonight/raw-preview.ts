/**
 * 카메라 RAW(DNG, CR2, CR3, NEF, ARW, RAF, ORF, RW2)에서 브라우저가 열 수 있는 미리보기를 찾는다.
 * 브라우저는 RAW 자체를 풀지 못하지만, 카메라와 휴대폰은 거의 다 파일 안에 JPEG 미리보기를 함께 넣는다.
 * 갤럭시 DNG는 SubIFD에 원본 크기의 JPEG가 들어 있다. 그것을 꺼내 보통 사진처럼 줄여 올린다
 * (백엔드 저장소 docs/decisions.md 2026-11-30 "RAW 사진은 안에 든 미리보기로 올린다").
 *
 * 파일 전체를 읽지 않는다. 필요한 자리만 64KB 단위로 잘라 읽고, 찾은 미리보기는 원본 Blob의 조각(slice)으로 넘기므로
 * 수십 MB를 메모리에 복사하지 않는다.
 *
 * 찾는 곳:
 * - TIFF 꼴(DNG, CR2, NEF, ARW, ORF, RW2): IFD0부터 다음 IFD와 SubIFD를 따라가며 JPEGInterchangeFormat/Length,
 *   압축 6·7인 한 조각짜리 StripOffsets, RW2의 JpgFromRaw(0x002E)를 모은다. 8비트 RGB 무압축 썸네일도 마지막 수단으로 둔다.
 * - RAF: 머리의 JPEG 위치와 길이.
 * - 그래도 긴 변 1024px 이상인 것이 없으면(CR3, ORF의 제조사 칸 안 미리보기) 파일을 한 번 훑어 JPEG 시작(FFD8FF)을 찾는다.
 * JPEG 후보는 머리를 읽어 8비트 기본·점진 JPEG만 남긴다. DNG와 CR2의 RAW 데이터는 무손실 JPEG(SOF3)라 여기서 빠진다.
 */

export const RAW_EXTENSIONS = ["dng", "cr2", "cr3", "nef", "arw", "raf", "orf", "rw2"] as const

/** 휴대폰 갤러리와 브라우저가 RAW에 붙이는 형식. 파일 고르기에서 DNG가 보이도록 accept에도 넣는다 */
export const RAW_TYPES = [
  "image/x-adobe-dng",
  "image/dng",
  "image/x-canon-cr2",
  "image/x-canon-cr3",
  "image/x-nikon-nef",
  "image/x-sony-arw",
  "image/x-fuji-raf",
  "image/x-olympus-orf",
  "image/x-panasonic-rw2",
] as const

const RAW_NAME = new RegExp(`\\.(${RAW_EXTENSIONS.join("|")})$`, "i")

export function isRawFile(file: { type: string; name: string }): boolean {
  return RAW_NAME.test(file.name) || (RAW_TYPES as readonly string[]).includes(file.type.toLowerCase())
}

/** 이 크기보다 작은 미리보기만 찾았으면 파일을 훑어 더 큰 것이 있는지 본다 */
const ENOUGH_LONG_EDGE = 1024

export interface JpegPreview {
  kind: "jpeg"
  offset: number
  /** 끝을 모르면(훑어서 찾았는데 끝 표식이 없으면) 파일 끝까지다 */
  length: number
  width: number
  height: number
  /** 미리보기 JPEG에 방향 칸이 있으면 브라우저가 그것을 따라 세운다 */
  hasOrientation: boolean
}

export interface RgbPreview {
  kind: "rgb"
  strips: Array<{ offset: number; length: number }>
  width: number
  height: number
}

export type RawPreview = JpegPreview | RgbPreview

export interface RawPreviews {
  /** 큰 것부터. 앞의 것이 풀리지 않으면 다음 것을 쓴다 */
  previews: RawPreview[]
  /** RAW의 IFD0 방향(EXIF Orientation). 모르면 1 */
  orientation: number
}

/** 바이트를 잘라 읽는 곳. 브라우저에서는 File, 테스트에서는 배열 */
export interface ByteSource {
  size: number
  read(offset: number, length: number): Promise<Uint8Array>
}

export function blobSource(blob: Blob): ByteSource {
  return {
    size: blob.size,
    read: async (offset, length) => new Uint8Array(await blob.slice(offset, offset + length).arrayBuffer()),
  }
}

export function bytesSource(bytes: Uint8Array): ByteSource {
  return { size: bytes.length, read: async (offset, length) => bytes.subarray(offset, offset + length) }
}

const BLOCK = 64 * 1024
const MAX_BLOCKS = 8

/** 64KB 조각을 몇 개만 들고 있는 읽기. IFD와 JPEG 머리처럼 작은 값을 여러 번 읽을 때 쓴다 */
class Reader {
  private blocks = new Map<number, Uint8Array>()
  constructor(readonly source: ByteSource) {}

  get size() {
    return this.source.size
  }

  private async block(index: number): Promise<Uint8Array> {
    const cached = this.blocks.get(index)
    if (cached) {
      this.blocks.delete(index)
      this.blocks.set(index, cached)
      return cached
    }
    const start = index * BLOCK
    const data = await this.source.read(start, Math.min(BLOCK, this.size - start))
    this.blocks.set(index, data)
    if (this.blocks.size > MAX_BLOCKS) this.blocks.delete(this.blocks.keys().next().value!)
    return data
  }

  /** 파일 밖이면 짧게 돌려준다 */
  async bytes(offset: number, length: number): Promise<Uint8Array> {
    if (offset < 0 || offset >= this.size || length <= 0) return new Uint8Array(0)
    const end = Math.min(this.size, offset + length)
    const first = Math.floor(offset / BLOCK)
    const last = Math.floor((end - 1) / BLOCK)
    if (first === last) {
      const block = await this.block(first)
      return block.subarray(offset - first * BLOCK, end - first * BLOCK)
    }
    const out = new Uint8Array(end - offset)
    for (let index = first; index <= last; index++) {
      const block = await this.block(index)
      const from = Math.max(offset, index * BLOCK)
      const to = Math.min(end, index * BLOCK + block.length)
      out.set(block.subarray(from - index * BLOCK, to - index * BLOCK), from - offset)
    }
    return out
  }
}

const TYPE_SIZE: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 }

interface Entry {
  type: number
  count: number
  /** 값이 4바이트 안에 들면 칸 자리, 아니면 값이 있는 곳 */
  at: number
}

class Tiff {
  constructor(
    readonly reader: Reader,
    readonly little: boolean,
    /** TIFF 머리가 파일의 어디서 시작하는지. 오프셋은 여기서 센다 */
    readonly base = 0,
  ) {}

  private view(bytes: Uint8Array) {
    return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  }

  async u16(offset: number) {
    const bytes = await this.reader.bytes(this.base + offset, 2)
    return bytes.length < 2 ? null : this.view(bytes).getUint16(0, this.little)
  }

  async u32(offset: number) {
    const bytes = await this.reader.bytes(this.base + offset, 4)
    return bytes.length < 4 ? null : this.view(bytes).getUint32(0, this.little)
  }

  /** IFD의 칸들과 다음 IFD 자리 */
  async ifd(offset: number): Promise<{ entries: Map<number, Entry>; next: number } | null> {
    const count = await this.u16(offset)
    if (count === null || count === 0 || count > 1000) return null
    const bytes = await this.reader.bytes(this.base + offset + 2, count * 12 + 4)
    if (bytes.length < count * 12) return null
    const view = this.view(bytes)
    const entries = new Map<number, Entry>()
    for (let i = 0; i < count; i++) {
      const tag = view.getUint16(i * 12, this.little)
      const type = view.getUint16(i * 12 + 2, this.little)
      const n = view.getUint32(i * 12 + 4, this.little)
      const size = (TYPE_SIZE[type] ?? 0) * n
      const at = size <= 4 ? offset + 2 + i * 12 + 8 : view.getUint32(i * 12 + 8, this.little)
      entries.set(tag, { type, count: n, at })
    }
    const next = bytes.length >= count * 12 + 4 ? view.getUint32(count * 12, this.little) : 0
    return { entries, next }
  }

  /** 정수 칸의 값들. 너무 많으면 앞의 `limit`개만 */
  async numbers(entry: Entry | undefined, limit = 4096): Promise<number[]> {
    if (!entry || (entry.type !== 3 && entry.type !== 4 && entry.type !== 13)) return []
    const width = entry.type === 3 ? 2 : 4
    const n = Math.min(entry.count, limit)
    const bytes = await this.reader.bytes(this.base + entry.at, n * width)
    const view = this.view(bytes)
    const out: number[] = []
    for (let i = 0; i + width <= bytes.length; i += width) {
      out.push(width === 2 ? view.getUint16(i, this.little) : view.getUint32(i, this.little))
    }
    return out
  }
}

const TAG = {
  width: 0x0100,
  height: 0x0101,
  bits: 0x0102,
  compression: 0x0103,
  photometric: 0x0106,
  stripOffsets: 0x0111,
  orientation: 0x0112,
  samples: 0x0115,
  stripByteCounts: 0x0117,
  subIfds: 0x014a,
  jpegOffset: 0x0201,
  jpegLength: 0x0202,
  jpgFromRaw: 0x002e,
} as const

interface Candidate {
  offset: number
  length: number
}

/** TIFF 머리. 표준(42) 말고도 ORF(IIRO, IIRS, MMOR)와 RW2(IIU)의 표식을 받는다 */
async function openTiff(reader: Reader, base = 0): Promise<{ tiff: Tiff; first: number } | null> {
  const head = await reader.bytes(base, 8)
  if (head.length < 8) return null
  const order = String.fromCharCode(head[0], head[1])
  if (order !== "II" && order !== "MM") return null
  const tiff = new Tiff(reader, order === "II", base)
  const magic = await tiff.u16(2)
  if (magic !== 42 && magic !== 0x4f52 && magic !== 0x5352 && magic !== 0x55) return null
  const first = await tiff.u32(4)
  if (!first) return null
  return { tiff, first }
}

/** IFD를 따라가며 미리보기 후보를 모은다 */
async function tiffCandidates(reader: Reader): Promise<{ jpegs: Candidate[]; rgbs: RgbPreview[]; orientation: number } | null> {
  const opened = await openTiff(reader)
  if (!opened) return null
  const { tiff, first } = opened
  const jpegs: Candidate[] = []
  const rgbs: RgbPreview[] = []
  const seen = new Set<number>()
  let orientation = 1

  const walk = async (start: number, depth: number, chain: boolean) => {
    let offset = start
    let hops = 0
    while (offset && !seen.has(offset) && offset < reader.size && hops < 16) {
      seen.add(offset)
      hops++
      const ifd = await tiff.ifd(offset)
      if (!ifd) return
      const { entries } = ifd
      if (depth === 0 && hops === 1) {
        const value = (await tiff.numbers(entries.get(TAG.orientation)))[0]
        if (value >= 1 && value <= 8) orientation = value
      }

      const jpegOffset = (await tiff.numbers(entries.get(TAG.jpegOffset)))[0]
      const jpegLength = (await tiff.numbers(entries.get(TAG.jpegLength)))[0]
      if (jpegOffset && jpegLength) jpegs.push({ offset: tiff.base + jpegOffset, length: jpegLength })

      const fromRaw = entries.get(TAG.jpgFromRaw)
      if (fromRaw && fromRaw.count > 4) jpegs.push({ offset: tiff.base + fromRaw.at, length: fromRaw.count })

      const compression = (await tiff.numbers(entries.get(TAG.compression)))[0]
      const stripEntry = entries.get(TAG.stripOffsets)
      if ((compression === 6 || compression === 7) && stripEntry?.count === 1) {
        const [start] = await tiff.numbers(stripEntry)
        const [length] = await tiff.numbers(entries.get(TAG.stripByteCounts))
        if (start && length) jpegs.push({ offset: tiff.base + start, length })
      }
      if (compression === 1 && stripEntry) {
        const rgb = await rgbThumbnail(tiff, entries)
        if (rgb) rgbs.push(rgb)
      }

      if (depth < 3) {
        for (const sub of await tiff.numbers(entries.get(TAG.subIfds), 16)) await walk(sub, depth + 1, false)
      }
      if (!chain) return
      offset = ifd.next
    }
  }

  await walk(first, 0, true)
  return { jpegs, rgbs, orientation }
}

/** 8비트 RGB 무압축 썸네일(옛 갤럭시 DNG의 504px 같은). 크기가 맞지 않으면 버린다 */
async function rgbThumbnail(tiff: Tiff, entries: Map<number, Entry>): Promise<RgbPreview | null> {
  const [width] = await tiff.numbers(entries.get(TAG.width))
  const [height] = await tiff.numbers(entries.get(TAG.height))
  const [photometric] = await tiff.numbers(entries.get(TAG.photometric))
  const [samples] = await tiff.numbers(entries.get(TAG.samples))
  const bits = await tiff.numbers(entries.get(TAG.bits))
  if (!width || !height || photometric !== 2 || samples !== 3 || !bits.length || bits.some((value) => value !== 8)) return null
  if (width * height > 1024 * 1024) return null
  const offsets = await tiff.numbers(entries.get(TAG.stripOffsets))
  const lengths = await tiff.numbers(entries.get(TAG.stripByteCounts))
  if (!offsets.length || offsets.length !== lengths.length) return null
  const strips = offsets.map((offset, i) => ({ offset: tiff.base + offset, length: lengths[i] }))
  const total = strips.reduce((sum, strip) => sum + strip.length, 0)
  if (total !== width * height * 3 || strips.some((strip) => strip.offset + strip.length > tiff.reader.size)) return null
  return { kind: "rgb", strips, width, height }
}

/** RAF 머리의 JPEG 자리(84바이트에 위치, 88바이트에 길이, 빅 엔디언) */
async function rafCandidates(reader: Reader): Promise<Candidate[]> {
  const head = await reader.bytes(0, 92)
  if (head.length < 92 || String.fromCharCode(...head.subarray(0, 15)) !== "FUJIFILMCCD-RAW") return []
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength)
  return [{ offset: view.getUint32(84), length: view.getUint32(88) }]
}

export interface JpegHeader {
  width: number
  height: number
  /** 브라우저가 풀 수 있는 8비트 기본·점진 JPEG인지. 무손실(SOF3)이나 산술 부호화는 아니다 */
  decodable: boolean
  hasOrientation: boolean
  /** 압축 데이터가 시작하는 곳(SOS 다음) */
  dataStart: number
}

/** JPEG 머리를 표식 단위로 건너뛰며 읽는다. JPEG가 아니면 null */
export async function readJpegHeader(source: ByteSource | Reader, offset: number): Promise<JpegHeader | null> {
  const reader = source instanceof Reader ? source : new Reader(source)
  const soi = await reader.bytes(offset, 2)
  if (soi.length < 2 || soi[0] !== 0xff || soi[1] !== 0xd8) return null
  let at = offset + 2
  let size: { width: number; height: number; decodable: boolean } | null = null
  let hasOrientation = false
  for (let guard = 0; guard < 64; guard++) {
    const head = await reader.bytes(at, 4)
    if (head.length < 4 || head[0] !== 0xff) return null
    const marker = head[1]
    if (marker === 0xff) {
      at += 1
      continue
    }
    const length = (head[2] << 8) | head[3]
    if (length < 2) return null
    if (marker === 0xda) {
      if (!size) return null
      return { ...size, hasOrientation, dataStart: at + 2 + length }
    }
    // SOF0~SOF15 가운데 DHT(C4), JPG(C8), DAC(CC)는 프레임 표식이 아니다
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const frame = await reader.bytes(at + 4, 6)
      if (frame.length < 6) return null
      const precision = frame[0]
      const height = (frame[1] << 8) | frame[2]
      const width = (frame[3] << 8) | frame[4]
      const components = frame[5]
      if (!width || !height) return null
      const decodable = (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) && precision === 8 && (components === 1 || components === 3)
      size = { width, height, decodable }
    } else if (marker === 0xe1 && !hasOrientation) {
      hasOrientation = await exifHasOrientation(reader, at + 4, length - 2)
    }
    at += 2 + length
  }
  return null
}

/** APP1 EXIF의 IFD0에 방향 칸(1이 아닌 값)이 있는지 */
async function exifHasOrientation(reader: Reader, start: number, length: number): Promise<boolean> {
  const head = await reader.bytes(start, 6)
  if (length < 14 || String.fromCharCode(...head) !== "Exif\0\0") return false
  const opened = await openTiff(reader, start + 6)
  if (!opened) return false
  const ifd = await opened.tiff.ifd(opened.first)
  const value = (await opened.tiff.numbers(ifd?.entries.get(TAG.orientation)))[0]
  return value >= 2 && value <= 8
}

async function checkJpeg(reader: Reader, candidate: Candidate): Promise<JpegPreview | null> {
  if (candidate.offset <= 0 || candidate.length < 4 || candidate.offset + 4 > reader.size) return null
  const header = await readJpegHeader(reader, candidate.offset)
  if (!header?.decodable) return null
  return {
    kind: "jpeg",
    offset: candidate.offset,
    length: Math.min(candidate.length, reader.size - candidate.offset),
    width: header.width,
    height: header.height,
    hasOrientation: header.hasOrientation,
  }
}

const SCAN_CHUNK = 1024 * 1024

/**
 * 파일을 처음부터 한 번 훑어 JPEG를 찾는다. JPEG 머리를 읽으면 압축 데이터로 건너뛰고, 그 안의 끝 표식(FFD9)까지를
 * 하나로 본다. 압축 데이터 안의 FF는 00이나 RST(D0~D7)만 뒤따르므로 끝 표식을 잘못 짚지 않는다.
 */
async function scanJpegs(reader: Reader): Promise<JpegPreview[]> {
  const found: JpegPreview[] = []
  const source = reader.source
  let open: { header: JpegHeader; offset: number; keep: boolean } | null = null
  let pos = 0
  while (pos < source.size - 3) {
    const chunk = await source.read(pos, Math.min(SCAN_CHUNK + 3, source.size - pos))
    let next = pos + Math.max(1, chunk.length - 3)
    let i = 0
    while (i < chunk.length - 3) {
      i = chunk.indexOf(0xff, i)
      if (i < 0 || i >= chunk.length - 3) break
      const at = pos + i
      if (open) {
        if (chunk[i + 1] === 0xd9) {
          if (open.keep) {
            found.push({
              kind: "jpeg",
              offset: open.offset,
              length: at + 2 - open.offset,
              width: open.header.width,
              height: open.header.height,
              hasOrientation: open.header.hasOrientation,
            })
          }
          open = null
        }
        i += 1
        continue
      }
      if (chunk[i + 1] === 0xd8 && chunk[i + 2] === 0xff) {
        const header = await readJpegHeader(reader, at)
        if (header) {
          open = { header, offset: at, keep: header.decodable }
          if (header.dataStart > pos + i + 1) {
            if (header.dataStart >= pos + chunk.length - 3) {
              next = header.dataStart
              break
            }
            i = header.dataStart - pos
            continue
          }
        }
      }
      i += 1
    }
    pos = Math.max(next, pos + 1)
  }
  // 끝 표식 없이 파일이 끝나면 끝까지를 준다. 디코더가 풀 수 있으면 쓴다
  if (open?.keep) {
    found.push({
      kind: "jpeg",
      offset: open.offset,
      length: source.size - open.offset,
      width: open.header.width,
      height: open.header.height,
      hasOrientation: open.header.hasOrientation,
    })
  }
  return found
}

const area = (preview: RawPreview) => preview.width * preview.height

/** RAW 안의 미리보기를 큰 것부터 늘어놓는다. 하나도 없으면 빈 배열이다 */
export async function findRawPreviews(source: ByteSource): Promise<RawPreviews> {
  const reader = new Reader(source)
  const fromTiff = await tiffCandidates(reader)
  const candidates = [...(fromTiff?.jpegs ?? []), ...(await rafCandidates(reader))]
  const jpegs: JpegPreview[] = []
  for (const candidate of candidates) {
    const preview = await checkJpeg(reader, candidate)
    if (preview && !jpegs.some((other) => other.offset === preview.offset)) jpegs.push(preview)
  }
  if (!jpegs.some((preview) => Math.max(preview.width, preview.height) >= ENOUGH_LONG_EDGE)) {
    for (const preview of await scanJpegs(reader)) {
      if (!jpegs.some((other) => other.offset === preview.offset)) jpegs.push(preview)
    }
  }
  const previews: RawPreview[] = [...jpegs, ...(fromTiff?.rgbs ?? [])]
  previews.sort((a, b) => area(b) - area(a) || (a.kind === "jpeg" ? -1 : 1))
  return { previews, orientation: fromTiff?.orientation ?? 1 }
}

/**
 * EXIF 방향대로 세워 그리는 캔버스 변환. 그릴 그림의 크기(`width`x`height`, 세우기 전)를 받아 setTransform 인자를 준다.
 * 5~8은 가로세로가 바뀌므로 캔버스를 `height`x`width`로 만든다. 값의 뜻은 EXIF 2.32(CIPA DC-008-2019) Orientation 칸.
 */
export function orientationTransform(orientation: number, width: number, height: number): [number, number, number, number, number, number] {
  switch (orientation) {
    case 2:
      return [-1, 0, 0, 1, width, 0]
    case 3:
      return [-1, 0, 0, -1, width, height]
    case 4:
      return [1, 0, 0, -1, 0, height]
    case 5:
      return [0, 1, 1, 0, 0, 0]
    case 6:
      return [0, 1, -1, 0, height, 0]
    case 7:
      return [0, -1, -1, 0, height, width]
    case 8:
      return [0, -1, 1, 0, 0, width]
    default:
      return [1, 0, 0, 1, 0, 0]
  }
}
