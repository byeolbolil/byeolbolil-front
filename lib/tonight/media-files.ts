/**
 * 고른 사진과 영상을 올릴 모양으로 만든다. 브라우저에서만 돈다.
 *
 * 사진: 줄이기 전에 촬영 정보(EXIF)를 읽고, 긴 변 2048px JPEG와 긴 변 480px 작은 사진으로 다시 그린다. 캔버스로 다시
 * 저장하므로 위치 정보를 포함한 EXIF가 모두 빠진다. 촬영 정보는 따로 읽어 서버에 보낸다. 좌표 후기를 쓸 때만 지우기 전에
 * 촬영 위치를 읽어 두고(`readLocation`), 후기의 자리를 그곳으로 맞출지 묻는 데 쓴다. 촬영 위치는 서버에 보내지 않는다.
 * RAW(DNG 같은): 브라우저가 풀지 못하므로 파일 안의 JPEG 미리보기를 꺼내 같은 길로 줄인다(raw-preview.ts). 촬영 정보와
 * 찍은 시각, 촬영 위치는 원본 RAW에서 읽는다. 올라가는 것은 다시 저장한 JPEG뿐이다.
 * 영상: 서버가 변환하지 않으므로 이 브라우저에서 실제로 재생되는지 시험하고, 첫 화면을 떠서 작은 사진으로 쓴다.
 * 원본을 올리되 파일 안의 위치 상자는 지운다(video-location.ts). 지우지 못하면 올리지 않는다.
 */
import {
  PHOTO_LONG_EDGE,
  PHOTO_MAX_BYTES,
  PHOTO_UNREADABLE_TEXT,
  RAW_UNREADABLE_TEXT,
  THUMB_LONG_EDGE,
  THUMB_MAX_BYTES,
  VIDEO_PROBLEM_TEXT,
  fitWithin,
  gpsFromExif,
  shotFromExif,
  takenAtFromExif,
  videoProblem,
  videoTypeOf,
  type MediaKind,
  type ShotInfo,
} from "./media"
import { blobSource, findRawPreviews, isRawFile, orientationTransform, type RawPreview, type RawPreviews } from "./raw-preview"
import { stripVideoLocation } from "./video-location"

export interface PreparedMedia {
  kind: MediaKind
  /** 올릴 본 파일. 사진은 다시 저장한 JPEG, 영상은 위치 상자만 지운 원본 */
  main: Blob
  contentType: string
  /** 목록용 작은 사진. 영상이면 첫 화면 */
  thumb: Blob
  width: number
  height: number
  durationSeconds: number | null
  shot: ShotInfo | null
  /** 사진을 찍은 시각(그 자리의 시계, "2026-11-28T02:10"). 서버에는 보내지 않고 후기의 밤을 미리 채우는 데만 쓴다 */
  takenAt: string | null
  /** 사진을 찍은 자리. 좌표 후기를 쓸 때만 읽고, 서버에는 보내지 않는다. 후기의 자리를 옮길지 묻는 데만 쓴다 */
  location: { lat: number; lon: number } | null
}

/** 올릴 수 없는 파일. 문구는 화면에 그대로 보여 준다 */
export class MediaProblem extends Error {}

// 촬영 정보로 읽는 칸. 묶음(IFD)마다 고르고 위치(GPS) 묶음은 읽지 않는다. 가벼운 묶음의 exifr는 칸 이름만 늘어놓은
// 배열을 받지 못해 이렇게 나눠 적는다
const EXIF_OPTIONS = {
  ifd0: ["Make", "Model"],
  exif: ["LensModel", "ISO", "ISOSpeedRatings", "ExposureTime", "FNumber", "FocalLength", "DateTimeOriginal", "CreateDate"],
  gps: false,
  ifd1: false,
  interop: false,
}

/** 좌표 후기를 쓸 때 더 읽는 위치 칸 */
const GPS_FIELDS = ["GPSLatitude", "GPSLatitudeRef", "GPSLongitude", "GPSLongitudeRef"]

type ShotRead = { shot: ShotInfo | null; takenAt: string | null; location: { lat: number; lon: number } | null }

/**
 * 촬영 정보와 찍은 시각을 읽는다. `readLocation`이면 촬영 위치도 읽는다. 읽지 못하면 없는 것으로 친다.
 * 가벼운 묶음은 JPEG와 HEIC만 읽으므로, TIFF 꼴인 RAW(`full`)는 전체 묶음으로 읽는다. 전체 묶음은 RAW를 고를 때만 받는다.
 */
export async function readShot(file: Blob, readLocation = false, full = false): Promise<ShotRead> {
  try {
    const { default: exifr } = full ? await import("exifr/dist/full.esm.mjs") : await import("exifr/dist/lite.esm.mjs")
    const options = readLocation ? { ...EXIF_OPTIONS, gps: GPS_FIELDS } : EXIF_OPTIONS
    const raw = (await exifr.parse(file, options as never)) as Record<string, unknown> | undefined
    return {
      shot: shotFromExif(raw ?? null),
      takenAt: takenAtFromExif(raw ?? null),
      location: readLocation ? gpsFromExif(raw ?? null) : null,
    }
  } catch {
    return { shot: null, takenAt: null, location: null }
  }
}

async function decode(file: Blob, problem = PHOTO_UNREADABLE_TEXT): Promise<ImageBitmap | HTMLImageElement> {
  try {
    // 휴대폰 사진은 EXIF의 회전 값을 따라 세워서 그린다
    return await createImageBitmap(file, { imageOrientation: "from-image" })
  } catch {
    const url = URL.createObjectURL(file)
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      return image
    } catch {
      throw new MediaProblem(problem)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

function sizeOf(source: ImageBitmap | HTMLImageElement | HTMLVideoElement): { width: number; height: number } {
  if (source instanceof HTMLVideoElement) return { width: source.videoWidth, height: source.videoHeight }
  if (source instanceof HTMLImageElement) return { width: source.naturalWidth, height: source.naturalHeight }
  return { width: source.width, height: source.height }
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality))
}

/**
 * 긴 변을 맞춰 JPEG로 그린다. 한도를 넘으면 품질을 낮춰 다시 저장한다.
 * `orientation`은 그림 자체에 방향 칸이 없는데 세워야 할 때(RAW의 미리보기)만 준다.
 */
async function drawJpeg(
  source: ImageBitmap | HTMLImageElement | HTMLVideoElement,
  longEdge: number,
  maxBytes: number,
  orientation = 1,
): Promise<{ blob: Blob; width: number; height: number }> {
  const drawn = fitWithin(sizeOf(source).width, sizeOf(source).height, longEdge)
  const turned = orientation >= 5 && orientation <= 8
  const width = turned ? drawn.height : drawn.width
  const height = turned ? drawn.width : drawn.height
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d")
  if (!context) throw new MediaProblem(PHOTO_UNREADABLE_TEXT)
  context.setTransform(...orientationTransform(orientation, drawn.width, drawn.height))
  context.drawImage(source, 0, 0, drawn.width, drawn.height)
  for (const quality of [0.9, 0.82, 0.74, 0.66, 0.58, 0.5, 0.4]) {
    const blob = await toBlob(canvas, quality)
    if (blob && blob.size <= maxBytes) return { blob, width, height }
  }
  throw new MediaProblem("사진을 3MB 안으로 줄이지 못했어요.")
}

/** RAW 안의 미리보기 하나를 그림으로 푼다. 원본에서 잘라 낸 조각만 넘기므로 파일을 복사하지 않는다 */
async function decodePreview(file: Blob, preview: RawPreview): Promise<ImageBitmap | HTMLImageElement> {
  if (preview.kind === "jpeg") return decode(file.slice(preview.offset, preview.offset + preview.length, "image/jpeg"), RAW_UNREADABLE_TEXT)
  const pixels = new Uint8ClampedArray(preview.width * preview.height * 4)
  let at = 0
  for (const strip of preview.strips) {
    const rgb = new Uint8Array(await file.slice(strip.offset, strip.offset + strip.length).arrayBuffer())
    for (let i = 0; i + 2 < rgb.length; i += 3, at += 4) {
      pixels[at] = rgb[i]
      pixels[at + 1] = rgb[i + 1]
      pixels[at + 2] = rgb[i + 2]
      pixels[at + 3] = 255
    }
  }
  return createImageBitmap(new ImageData(pixels, preview.width, preview.height))
}

/**
 * RAW의 미리보기를 큰 것부터 풀어 본다. 미리보기 JPEG에 방향 칸이 있으면 브라우저가 세우고, 없으면 RAW의 방향으로 세운다.
 */
async function decodeRaw(file: File, found: RawPreviews): Promise<{ image: ImageBitmap | HTMLImageElement; orientation: number }> {
  for (const preview of found.previews) {
    try {
      const image = await decodePreview(file, preview)
      const own = preview.kind === "jpeg" && preview.hasOrientation
      return { image, orientation: own ? 1 : found.orientation }
    } catch {
      // 다음 미리보기를 본다
    }
  }
  throw new MediaProblem(RAW_UNREADABLE_TEXT)
}

/** RAW의 촬영 정보. 원본에서 못 읽으면(CR3처럼 전체 묶음도 모르는 꼴) 꺼낸 미리보기 JPEG의 EXIF로 채운다 */
async function readRawShot(file: File, readLocation: boolean, found: RawPreviews): Promise<ShotRead> {
  const read = await readShot(file, readLocation, true)
  if (read.shot || read.takenAt) return read
  const jpeg = found.previews.find((preview) => preview.kind === "jpeg")
  return jpeg ? readShot(file.slice(jpeg.offset, jpeg.offset + jpeg.length, "image/jpeg"), readLocation) : read
}

export async function preparePhoto(file: File, { readLocation = false } = {}): Promise<PreparedMedia> {
  const found = isRawFile(file) ? await findRawPreviews(blobSource(file)).catch(() => ({ previews: [], orientation: 1 })) : null
  if (found && !found.previews.length) throw new MediaProblem(RAW_UNREADABLE_TEXT)
  // 다시 그리면 EXIF가 사라지므로 먼저 읽는다
  const { shot, takenAt, location } = found ? await readRawShot(file, readLocation, found) : await readShot(file, readLocation)
  const { image, orientation } = found ? await decodeRaw(file, found) : { image: await decode(file), orientation: 1 }
  try {
    const main = await drawJpeg(image, PHOTO_LONG_EDGE, PHOTO_MAX_BYTES, orientation)
    const thumb = await drawJpeg(image, THUMB_LONG_EDGE, THUMB_MAX_BYTES, orientation)
    return {
      kind: "PHOTO",
      main: main.blob,
      contentType: "image/jpeg",
      thumb: thumb.blob,
      width: main.width,
      height: main.height,
      durationSeconds: null,
      shot,
      takenAt,
      location,
    }
  } finally {
    if ("close" in image) image.close()
  }
}

function waitFor(target: EventTarget, event: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup()
      reject(new MediaProblem(VIDEO_PROBLEM_TEXT.unplayable))
    }, timeoutMs)
    const done = () => {
      cleanup()
      resolve()
    }
    const fail = () => {
      cleanup()
      reject(new MediaProblem(VIDEO_PROBLEM_TEXT.unplayable))
    }
    const cleanup = () => {
      clearTimeout(timer)
      target.removeEventListener(event, done)
      target.removeEventListener("error", fail)
    }
    target.addEventListener(event, done, { once: true })
    target.addEventListener("error", fail, { once: true })
  })
}

/** 길이를 적지 않은 영상(브라우저가 녹화한 것 같은)은 끝으로 넘겨 봐야 길이를 안다. 그래도 모르면 NaN이다 */
async function durationOf(video: HTMLVideoElement): Promise<number> {
  if (Number.isFinite(video.duration)) return video.duration
  const changed = waitFor(video, "durationchange", 5_000).catch(() => {})
  video.currentTime = Number.MAX_SAFE_INTEGER
  await changed
  const duration = video.duration
  return Number.isFinite(duration) ? duration : Number.NaN
}

export async function prepareVideo(file: File): Promise<PreparedMedia> {
  const contentType = videoTypeOf(file)
  const early = videoProblem(contentType, file.size, null)
  if (early) throw new MediaProblem(VIDEO_PROBLEM_TEXT[early])

  const url = URL.createObjectURL(file)
  const video = document.createElement("video")
  video.muted = true
  video.playsInline = true
  video.preload = "auto"
  try {
    const loaded = waitFor(video, "loadeddata", 10_000)
    video.src = url
    // 휴대폰 브라우저는 재생을 시작하기 전에는 첫 화면을 읽지 않는다. 소리 없는 재생은 누르지 않아도 되므로 바로 건다
    const played = video.play().then(
      () => true,
      () => false,
    )
    await loaded
    // 소리만 있거나 그림을 풀지 못하는 형식(아이폰의 HEVC를 못 푸는 브라우저 같은)은 화면 크기가 0이다
    if (!video.videoWidth || !video.videoHeight || !(await played)) throw new MediaProblem(VIDEO_PROBLEM_TEXT.unplayable)
    video.pause()

    const duration = await durationOf(video)
    const tooLong = videoProblem(contentType, file.size, duration)
    if (tooLong) throw new MediaProblem(VIDEO_PROBLEM_TEXT[tooLong])

    // 첫 화면을 떠서 작은 사진으로 쓴다
    const seeked = waitFor(video, "seeked", 5_000)
    video.currentTime = 0
    await seeked
    const poster = await drawJpeg(video, THUMB_LONG_EDGE, THUMB_MAX_BYTES)
    let main: Blob
    try {
      main = await stripVideoLocation(file)
    } catch {
      throw new MediaProblem(VIDEO_PROBLEM_TEXT.location)
    }
    return {
      kind: "VIDEO",
      main,
      contentType,
      thumb: poster.blob,
      width: video.videoWidth,
      height: video.videoHeight,
      durationSeconds: Math.round(duration * 100) / 100,
      shot: null,
      takenAt: null,
      location: null,
    }
  } finally {
    video.removeAttribute("src")
    video.load()
    URL.revokeObjectURL(url)
  }
}
