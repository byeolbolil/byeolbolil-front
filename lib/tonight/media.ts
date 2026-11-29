/**
 * 후기에 붙는 사진과 영상. 규칙은 서버와 같다(백엔드 저장소 docs/API.md "사진과 영상 붙이기",
 * docs/decisions.md 2026-11-29 "사진과 영상 후기").
 * 여기는 화면과 상관없는 계산만 둔다. 파일을 열고 줄이는 일은 media-files.ts에 있다.
 */

import { RAW_EXTENSIONS, RAW_TYPES, isRawFile } from "./raw-preview"

export type MediaKind = "PHOTO" | "VIDEO"

/** 사진 파일에서 읽은 촬영 정보. 모르는 칸은 null이다. 위치는 읽지 않는다 */
export interface ShotInfo {
  camera: string | null
  lens: string | null
  iso: number | null
  exposureSeconds: number | null
  fNumber: number | null
  focalLengthMm: number | null
}

/** 장비 묶음, 또는 사진에 옮겨 적힌 그때의 값 */
export interface Gear {
  name: string
  body: string | null
  lens: string | null
  extras: string | null
}

export interface GearSet extends Gear {
  gearSetId: number
}

export interface ReportMedia {
  mediaId: number
  kind: MediaKind
  url: string
  thumbUrl: string
  contentType: string
  width: number
  height: number
  durationSeconds: number | null
  shot: ShotInfo | null
  gear: Gear | null
  hidden: boolean
}

export type FlagReason = "UNRELATED" | "AD" | "ABUSE" | "OFFENSIVE" | "PRIVATE_LOCATION"

export const FLAG_REASONS: ReadonlyArray<{ value: FlagReason; label: string }> = [
  { value: "UNRELATED", label: "관계없는 사진" },
  { value: "AD", label: "광고" },
  { value: "ABUSE", label: "욕설" },
  { value: "OFFENSIVE", label: "불쾌한 사진" },
  { value: "PRIVATE_LOCATION", label: "사유지나 개인 위치" },
]

// 서버와 같은 정책값
export const MAX_MEDIA_PER_REPORT = 3
export const PHOTO_MAX_BYTES = 3 * 1024 * 1024
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024
export const THUMB_MAX_BYTES = 512 * 1024
export const VIDEO_MAX_SECONDS = 30
/** 서버는 30.5초까지 받는다. 브라우저가 읽는 길이가 30.03초처럼 조금 넘게 나올 때가 있어서다 */
export const VIDEO_DURATION_TOLERANCE = 0.5
export const TEXT_MAX = 2000
export const GEAR_FIELD_MAX = 40
/** 사진은 긴 변 2048px, 목록용 작은 사진은 긴 변 480px로 줄인다 */
export const PHOTO_LONG_EDGE = 2048
export const THUMB_LONG_EDGE = 480
export const VIDEO_TYPES = ["video/mp4", "video/quicktime"] as const

/** 긴 변이 `max`를 넘지 않게 줄인 크기. 작은 사진은 키우지 않는다 */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const long = Math.max(width, height)
  if (long <= max) return { width, height }
  const scale = max / long
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** 칸 하나를 40자로 자른다. 비었으면 null */
export function clip(value: string | null | undefined, max = GEAR_FIELD_MAX): string | null {
  const trimmed = (value ?? "").replace(/\s+/g, " ").trim()
  if (!trimmed) return null
  return Array.from(trimmed).slice(0, max).join("")
}

/**
 * 기종 이름. 제조사가 기종 이름 앞에 이미 있으면("Canon EOS R6") 그대로, 없으면 붙인다("SONY" + "ILCE-7M4").
 */
export function cameraName(make: string | null | undefined, model: string | null | undefined): string | null {
  const m = clip(model, 200)
  const brand = clip(make, 200)
  if (!m) return brand ? clip(brand) : null
  if (!brand || m.toLowerCase().startsWith(brand.toLowerCase())) return clip(m)
  return clip(`${brand} ${m}`)
}

const positive = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null

/** exifr가 읽은 값에서 촬영 정보를 고른다. 위치 칸은 읽지 않는다 */
export function shotFromExif(raw: Record<string, unknown> | null | undefined): ShotInfo | null {
  if (!raw) return null
  const iso = positive(Array.isArray(raw.ISO) ? raw.ISO[0] : raw.ISO) ?? positive(raw.ISOSpeedRatings)
  const shot: ShotInfo = {
    camera: cameraName(raw.Make as string | undefined, raw.Model as string | undefined),
    lens: clip((raw.LensModel as string | undefined) ?? (raw.Lens as string | undefined)),
    iso: iso === null ? null : Math.round(iso),
    exposureSeconds: positive(raw.ExposureTime),
    fNumber: positive(raw.FNumber),
    focalLengthMm: positive(raw.FocalLength),
  }
  return isEmptyShot(shot) ? null : shot
}

const pad = (value: number) => String(value).padStart(2, "0")

/**
 * 찍은 시각(EXIF `DateTimeOriginal`)을 그 자리의 시계 그대로 "2026-11-28T02:10"으로 꺼낸다. 시간대 칸은 보지 않는다.
 * 밤을 가르는 데는 찍은 곳의 시계가 맞다. exifr는 시간대 없는 시각을 브라우저의 시간대로 읽으므로 그 시간대로 되돌려 적는다.
 * 읽지 못하면 null이다.
 */
export function takenAtFromExif(raw: Record<string, unknown> | null | undefined): string | null {
  const value = raw?.DateTimeOriginal ?? raw?.CreateDate
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`
  }
  if (typeof value === "string") {
    const match = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2})/.exec(value.trim())
    if (!match || match[1] === "0000") return null
    return `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}`
  }
  return null
}

export function isEmptyShot(shot: ShotInfo | null): boolean {
  return !shot || Object.values(shot).every((value) => value === null)
}

/**
 * 사진의 촬영 위치(EXIF GPS). 좌표 후기의 자리를 사진을 찍은 곳으로 맞출지 묻는 데만 쓰고 서버에는 보내지 않는다.
 * exifr가 계산한 `latitude`, `longitude`를 쓴다. 0,0이나 범위 밖의 값은 위치가 없는 것으로 본다.
 */
export function gpsFromExif(raw: Record<string, unknown> | null | undefined): { lat: number; lon: number } | null {
  const lat = raw?.latitude
  const lon = raw?.longitude
  if (typeof lat !== "number" || typeof lon !== "number" || !Number.isFinite(lat) || !Number.isFinite(lon)) return null
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) return null
  return { lat, lon }
}

/** 셔터 속도. 1초보다 짧으면 "1/30초", 길면 "15초" */
export function exposureText(seconds: number): string {
  if (seconds >= 1) return `${Number.isInteger(seconds) ? seconds : Number(seconds.toFixed(1))}초`
  return `1/${Math.round(1 / seconds)}초`
}

const trimNumber = (value: number) => String(Number(value.toFixed(1)))

/** 촬영 정보 한 줄. "SONY ILCE-7M4 · 14mm · f/1.8 · 15초 · ISO 3200". 아무것도 없으면 빈 문자열 */
export function shotText(shot: ShotInfo | null, { withCamera = true } = {}): string {
  if (!shot) return ""
  const parts: string[] = []
  if (withCamera && shot.camera) parts.push(shot.camera)
  if (shot.focalLengthMm) parts.push(`${trimNumber(shot.focalLengthMm)}mm`)
  if (shot.fNumber) parts.push(`f/${trimNumber(shot.fNumber)}`)
  if (shot.exposureSeconds) parts.push(exposureText(shot.exposureSeconds))
  if (shot.iso) parts.push(`ISO ${shot.iso}`)
  return parts.join(" · ")
}

/** 장비를 짧게. 묶음 이름이 곧 짧은 표시다 */
export function gearText(gear: Gear | null): string {
  return gear?.name ?? ""
}

/** 장비의 자세한 표시. "Sony A7M4 · 14mm f/1.8 · 삼각대" */
export function gearDetail(gear: Gear | null): string {
  if (!gear) return ""
  return [gear.body, gear.lens, gear.extras].filter(Boolean).join(" · ")
}

/**
 * 고른 묶음이 없을 때 촬영 정보로 만들자고 제안할 묶음. 기종이 없으면 제안하지 않는다.
 * 이미 같은 본체와 렌즈의 묶음이 있으면 그것을 고르면 되므로 제안하지 않는다.
 */
export function suggestedGear(shot: ShotInfo | null, saved: readonly GearSet[]): Gear | null {
  if (!shot?.camera) return null
  const same = saved.some(
    (set) => (set.body ?? "").toLowerCase() === shot.camera!.toLowerCase() && (set.lens ?? "") === (shot.lens ?? ""),
  )
  if (same) return null
  const name = clip(shot.lens ? `${shot.camera} + ${shot.lens}` : shot.camera)!
  return { name, body: shot.camera, lens: shot.lens, extras: null }
}

/** 촬영 정보로 저장해 둔 묶음 가운데 같은 본체와 렌즈의 것 */
export function matchingGear(shot: ShotInfo | null, saved: readonly GearSet[]): GearSet | null {
  if (!shot?.camera) return null
  return (
    saved.find(
      (set) => (set.body ?? "").toLowerCase() === shot.camera!.toLowerCase() && (set.lens ?? "") === (shot.lens ?? ""),
    ) ?? null
  )
}

export type VideoProblem = "type" | "size" | "long" | "noDuration" | "unplayable" | "location"

/** 올리기 전에 볼 영상의 문제. 재생 시험은 media-files.ts가 따로 한다 */
export function videoProblem(type: string, size: number, durationSeconds: number | null): VideoProblem | null {
  if (!(VIDEO_TYPES as readonly string[]).includes(type.toLowerCase())) return "type"
  if (size > VIDEO_MAX_BYTES) return "size"
  if (durationSeconds === null) return null
  // 끝까지 넘겨 봐도 길이를 모르면 30초를 넘는지 알 수 없다. 서버도 길이 없는 영상은 받지 않는다
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return "noDuration"
  if (durationSeconds > VIDEO_MAX_SECONDS + VIDEO_DURATION_TOLERANCE) return "long"
  return null
}

export const VIDEO_PROBLEM_TEXT: Record<VideoProblem, string> = {
  type: "영상은 MP4나 MOV만 올릴 수 있어요.",
  size: "영상은 50MB까지 올릴 수 있어요.",
  long: "영상은 30초까지 올릴 수 있어요. 잘라서 다시 골라 주세요.",
  noDuration: "영상 길이를 읽지 못했어요. 다른 앱으로 다시 저장해서 골라 주세요.",
  unplayable: "이 영상은 브라우저에서 재생되지 않아요. 호환 형식(H.264 MP4)으로 다시 저장해서 골라 주세요.",
  location: "영상의 위치 정보를 지우지 못해 올리지 않았어요. 다른 앱으로 다시 저장해서 골라 주세요.",
}

export const PHOTO_UNREADABLE_TEXT = "이 사진은 브라우저에서 열 수 없어요. JPEG로 저장해서 다시 골라 주세요."

/** RAW에서 브라우저가 열 수 있는 미리보기를 찾지 못했거나 풀지 못했을 때 */
export const RAW_UNREADABLE_TEXT = "이 파일은 올릴 수 없어요."

/**
 * 파일을 사진으로 볼지 영상으로 볼지. 둘 다 아니면 null.
 * 카메라 RAW는 형식이 비거나 application/octet-stream으로 올 때가 있어 이름으로도 사진으로 본다.
 */
export function kindOf(file: { type: string; name: string }): MediaKind | null {
  const type = file.type.toLowerCase()
  if (type.startsWith("image/")) return "PHOTO"
  if (type.startsWith("video/")) return "VIDEO"
  if (/\.(mov|mp4)$/i.test(file.name)) return "VIDEO"
  if (/\.(jpe?g|png|heic|heif|webp)$/i.test(file.name) || isRawFile(file)) return "PHOTO"
  return null
}

/** 파일 고르기의 accept. RAW는 휴대폰 갤러리에서 보이도록 확장자와 형식을 함께 적는다 */
export const MEDIA_ACCEPT = [
  "image/*",
  ...RAW_EXTENSIONS.map((extension) => `.${extension}`),
  ...RAW_TYPES,
  "video/mp4",
  "video/quicktime",
  ".mov",
].join(",")

/** MOV는 파일 형식이 비어 오는 브라우저가 있어 이름으로 채운다 */
export function videoTypeOf(file: { type: string; name: string }): string {
  if (file.type) return file.type.toLowerCase()
  return /\.mov$/i.test(file.name) ? "video/quicktime" : "video/mp4"
}

/** 장소 화면 목록에서 글을 접어 보여 줄지. 세 줄을 넘을 만큼 길거나 줄바꿈이 셋 넘게 있으면 접는다 */
export function needsFold(text: string, charsPerLine = 40): boolean {
  const lines = text.split("\n")
  const visual = lines.reduce((sum, line) => sum + Math.max(1, Math.ceil(Array.from(line).length / charsPerLine)), 0)
  return visual > 3
}
