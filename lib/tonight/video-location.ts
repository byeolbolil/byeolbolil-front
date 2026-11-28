/**
 * MP4와 MOV에서 촬영 위치를 지운다. 영상은 다시 인코딩하지 않고 원본을 올리므로, 파일 안의 상자(box, atom) 가운데
 * 위치를 담는 것만 찾아 지운다.
 *
 * 지우는 것:
 * - `©xyz`: 아이폰과 많은 안드로이드 폰이 `moov/udta`에 적는 ISO 6709 위치("+37.5665+126.9780/")
 * - `loci`: 3GPP 위치 상자(3GPP TS 26.244 8.2.6)
 * - `XMP_`: 카메라가 `udta`에 넣는 XMP 묶음. GPS 칸이 들어 있을 수 있다
 * - `moov/meta`의 `keys`가 `com.apple.quicktime.location.`으로 시작하는 이름에 매긴 `ilst` 값
 *   (아이폰의 `com.apple.quicktime.location.ISO6709` 같은 것)
 *
 * 상자를 빼내지 않고 이름을 `free`로 바꾸고 내용을 0으로 채운다. 크기가 그대로라 `stco`나 `co64`가 가리키는 영상
 * 데이터의 위치가 바뀌지 않는다. `free`는 읽는 쪽이 건너뛰는 빈 상자다(ISO/IEC 14496-12 8.1.2).
 *
 * 영상 트랙 안에 위치를 싣는 기기(GoPro의 GPMF, 드론의 자막 트랙)는 이 방법으로 지우지 못한다.
 */

const FREE = [0x66, 0x72, 0x65, 0x65] // "free"
const XYZ = "©xyz"
const SCRUB_TYPES = new Set([XYZ, "loci", "XMP_"])
// 안을 들여다볼 상자. 위치는 이 길로만 들어 있다
const CONTAINERS = new Set(["moov", "trak", "udta"])
const LOCATION_KEY_PREFIX = "com.apple.quicktime.location."

/** 상자 구조가 읽은 대로가 아닐 때. 위치를 지웠는지 장담할 수 없으므로 올리지 않는다 */
export class VideoStructureError extends Error {}

interface Box {
  type: string
  start: number
  headerSize: number
  end: number
}

function typeAt(bytes: Uint8Array, offset: number): string {
  // 상자 이름은 네 바이트이고 ©는 0xA9 한 바이트라 Latin-1로 읽는다
  return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3])
}

/** [start, end) 안의 상자들. 크기가 범위를 넘으면 VideoStructureError */
function children(bytes: Uint8Array, start: number, end: number): Box[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const boxes: Box[] = []
  let offset = start
  while (offset + 8 <= end) {
    let size = view.getUint32(offset)
    let headerSize = 8
    if (size === 1) {
      if (offset + 16 > end) throw new VideoStructureError("상자 크기를 읽지 못했다")
      size = Number(view.getBigUint64(offset + 8))
      headerSize = 16
    } else if (size === 0) {
      size = end - offset
    }
    if (size < headerSize || offset + size > end) throw new VideoStructureError("상자 크기가 범위를 넘는다")
    boxes.push({ type: typeAt(bytes, offset + 4), start: offset, headerSize, end: offset + size })
    offset += size
  }
  return boxes
}

function scrub(bytes: Uint8Array, box: Box): void {
  bytes.set(FREE, box.start + 4)
  bytes.fill(0, box.start + box.headerSize, box.end)
}

/** `keys` 상자에서 위치 이름의 번호(1부터)를 모은다 */
function locationKeyIndexes(bytes: Uint8Array, keys: Box): Set<number> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const indexes = new Set<number>()
  const body = keys.start + keys.headerSize
  if (body + 8 > keys.end) return indexes
  const count = view.getUint32(body + 4) // 앞 네 바이트는 버전과 플래그
  let offset = body + 8
  for (let index = 1; index <= count && offset + 8 <= keys.end; index++) {
    const size = view.getUint32(offset)
    if (size < 8 || offset + size > keys.end) throw new VideoStructureError("keys 항목 크기가 범위를 넘는다")
    let name = ""
    for (let i = offset + 8; i < offset + size; i++) name += String.fromCharCode(bytes[i])
    if (name.startsWith(LOCATION_KEY_PREFIX)) indexes.add(index)
    offset += size
  }
  return indexes
}

function scrubMeta(bytes: Uint8Array, meta: Box): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let body = meta.start + meta.headerSize
  // ISO의 meta는 버전과 플래그 네 바이트로 시작하고(대개 0), QuickTime의 meta는 바로 상자로 시작한다
  if (body + 4 <= meta.end && view.getUint32(body) === 0) body += 4
  const inner = children(bytes, body, meta.end)
  const keys = inner.find((box) => box.type === "keys")
  const locationIndexes = keys ? locationKeyIndexes(bytes, keys) : new Set<number>()
  let scrubbed = 0
  for (const box of inner) {
    if (SCRUB_TYPES.has(box.type)) {
      scrub(bytes, box)
      scrubbed++
    } else if (box.type === "ilst") {
      for (const item of children(bytes, box.start + box.headerSize, box.end)) {
        // keys가 있는 ilst의 항목 이름은 그 번호다
        const index = view.getUint32(item.start + 4)
        if (item.type === XYZ || locationIndexes.has(index)) {
          scrub(bytes, item)
          scrubbed++
        }
      }
    }
  }
  return scrubbed
}

/** `moov` 상자 바이트(머리 포함) 안의 위치를 그 자리에서 지운다. 지운 상자 수를 돌려준다 */
export function scrubMoov(bytes: Uint8Array): number {
  let scrubbed = 0
  const walk = (start: number, end: number) => {
    for (const box of children(bytes, start, end)) {
      if (SCRUB_TYPES.has(box.type)) {
        scrub(bytes, box)
        scrubbed++
      } else if (box.type === "meta") {
        scrubbed += scrubMeta(bytes, box)
      } else if (CONTAINERS.has(box.type)) {
        walk(box.start + box.headerSize, box.end)
      }
    }
  }
  walk(0, bytes.length)
  return scrubbed
}

async function readBytes(file: Blob, start: number, end: number): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await file.slice(start, end).arrayBuffer())
}

/**
 * 영상 파일의 위치를 지운 Blob을 돌려준다. 지울 것이 없으면 받은 파일을 그대로 돌려준다.
 * 맨 위 상자는 머리만 읽고 넘어가므로 50MB 영상을 통째로 메모리에 올리지 않는다. `moov`만 읽어 고친다.
 */
export async function stripVideoLocation(file: Blob): Promise<Blob> {
  const size = file.size
  const parts: BlobPart[] = []
  let offset = 0
  let copiedFrom = 0
  let scrubbed = 0
  let sawMoov = false
  while (offset + 8 <= size) {
    const head = await readBytes(file, offset, Math.min(offset + 16, size))
    const view = new DataView(head.buffer)
    let boxSize = view.getUint32(0)
    if (boxSize === 1) {
      if (head.length < 16) throw new VideoStructureError("상자 크기를 읽지 못했다")
      boxSize = Number(view.getBigUint64(8))
    } else if (boxSize === 0) {
      boxSize = size - offset
    }
    if (boxSize < 8 || offset + boxSize > size) throw new VideoStructureError("상자 크기가 파일을 넘는다")
    const type = typeAt(head, 4)
    if (type === "moov") {
      sawMoov = true
      const moov = await readBytes(file, offset, offset + boxSize)
      const count = scrubMoov(moov)
      if (count > 0) {
        parts.push(file.slice(copiedFrom, offset), moov)
        copiedFrom = offset + boxSize
        scrubbed += count
      }
    }
    offset += boxSize
  }
  if (!sawMoov) throw new VideoStructureError("moov 상자가 없다")
  if (scrubbed === 0) return file
  parts.push(file.slice(copiedFrom, size))
  return new Blob(parts, { type: file.type })
}
