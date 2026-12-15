"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { gearApi } from "@/lib/api/gear"
import { mediaApi, type MediaTarget } from "@/lib/api/media"
import { AuthRejected } from "@/lib/api/auth"
import { reportsApi, type PlacedReportBody } from "@/lib/api/reports"
import {
  MAX_MEDIA_PER_REPORT,
  TEXT_MAX,
  gearFromShot,
  kindOf,
  matchingGear,
  suggestedGear,
  type Gear,
  type GearSet,
} from "@/lib/tonight/media"
import { MediaFailed } from "@/lib/api/media"
import { MediaProblem, preparePhoto, prepareVideo } from "@/lib/tonight/media-files"
import {
  CONDITIONS,
  OUTCOMES,
  defaultReportNight,
  hasHiddenMedia,
  isReportableNight,
  mergedPointReport,
  myReportOn,
  nightOfShot,
  pastNightName,
  quickNights,
  reportFailureText,
  type PlacedReport,
  type ReportCondition,
  type ReportOutcome,
  type SpotReport,
  type SpotReports,
} from "@/lib/tonight/reports"
import { straightKm } from "@/lib/tonight/spots"
import { GearPanel } from "./gear-form"
import { PencilIcon, TrashIcon } from "./icons"
import { ReportMediaPicker, type PickedMedia } from "./report-media-picker"
import { Sheet } from "./sheet"

/**
 * 후기를 남길 곳. 명소는 명소와 밤으로 한 사람이 하나를 남긴다. 좌표는 지도에서 고른 자리에 남기고 정확한 위치를 공개할지
 * 고른다. 좌표 후기를 고칠 때는 `editing`으로 연다(밤은 바꿀 수 없다).
 */
export type ReportTarget =
  | {
      kind: "spot"
      spotId: number
      name: string
      /** 후기 화면에서 내 후기를 고치려고 열었으면 그 후기의 밤. 사진의 촬영 날짜로 밤을 바꾸지 않는다 */
      initialNight?: string
    }
  | { kind: "point"; lat: number; lon: number; name: string; editing?: PlacedReport }

interface ReportSheetProps {
  target: ReportTarget
  /** 오늘 밤의 날짜 */
  tonight: string
  /** 남기거나 지웠을 때. 문구는 앱이 알린다. partial은 후기는 남겼지만 올리지 못한 파일이 있을 때다 */
  onDone: (kind: "saved" | "removed" | "partial", failedUploads?: number) => void
  /** 남기거나 지우지 못했을 때. 사용자가 고칠 수 있는 까닭(하루 개수, 한국 밖)이면 그 문구가 온다 */
  onFailed: (reason?: string) => void
  /** 남기거나 올리는 중인지. 그동안 앱은 뒤로 가기로 시트를 닫지 않는다 */
  onBusyChange?: (busy: boolean) => void
  onClose: () => void
}

/**
 * 새 좌표 후기를 열 때 내 후기를 찾을 반경(km). 서버는 위치를 밝히지 않은 후기를 0.02도 칸(가운데까지 1.4km쯤)의 가운데로
 * 보고 거리를 재므로, 1km 안의 내 후기가 빠지지 않게 그만큼 넓게 묻는다
 */
const MINE_LOOKUP_KM = 3
/** 내 후기를 찾으며 넘겨 볼 근처 후기의 쪽 수. 한 쪽에 20개다 */
const MINE_LOOKUP_PAGES = 5

/** 사진을 찍은 자리가 이보다 가까우면 옮길지 묻지 않는다(km). 같은 주차장 안에서 몇 걸음 옮기는 것은 묻지 않으려는 정책값이다 */
const PHOTO_MOVE_MIN_KM = 0.1

/** 사진을 찍은 자리까지의 거리. "350m", "1.2km", "24km" */
function distanceText(km: number): string {
  if (km < 1) return `${Math.max(100, Math.round(km * 10) * 100)}m`
  return km < 10 ? `${km.toFixed(1)}km` : `${Math.round(km)}km`
}

/** 실패한 요청에서 사용자에게 보일 까닭을 꺼낸다 */
function failureReason(error: unknown): string | undefined {
  if (error instanceof AuthRejected) return reportFailureText(error.status, error.message) ?? undefined
  const response = (error as { response?: { status?: number; data?: { message?: string } } } | null)?.response
  if (response?.status) return reportFailureText(response.status, response.data?.message ?? "") ?? undefined
  return undefined
}

/** 지금 한국 시간의 시. 브라우저의 시간대와 상관없이 한국 시간으로 본다 */
function seoulHour(): number {
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Seoul" }).format(new Date()))
}

let pickSeq = 0

/**
 * 다녀온 밤의 후기를 고르는 시트. 밤, 어땠는지, 현장 사정을 고르고, 원하면 사진과 영상을 세 개까지 붙인다.
 * 사진을 붙이면 장비와 글 칸이 열린다. 그 밤에 이미 남겼으면 고른 것과 붙은 사진이 그대로 보이고 지울 수 있다.
 * 밤은 오늘 밤과 어젯밤을 바로 누르고, 그 앞은 날짜로 고른다. 지난 밤이면 언제든 되고 미래의 밤은 고를 수 없다.
 * 밤을 직접 고르기 전에 찍은 날짜가 있는 사진을 붙이면 그 사진의 밤으로 옮겨 둔다.
 *
 * 좌표 후기는 "정확한 위치 공개"를 고른다(기본은 끔). 위치가 든 사진을 붙이면 그 위치를 지우기 전에 후기의 자리를
 * 사진을 찍은 곳으로 옮길지 묻는다. 신고로 가려진 사진이 붙은 내 후기는 위치를 공개할 수 없다.
 */
export function ReportSheet({ target, tonight, onDone, onFailed, onBusyChange, onClose }: ReportSheetProps) {
  const spotId = target.kind === "spot" ? target.spotId : null
  const name = target.name
  const editing = target.kind === "point" ? (target.editing ?? null) : null
  const initialNight = target.kind === "spot" ? target.initialNight : editing?.nightDate
  /** 좌표 후기를 고칠 때는 밤을 바꿀 수 없다. 서버의 고치기가 밤을 받지 않는다 */
  const nightLocked = editing !== null
  const nights = quickNights(tonight)
  const [night, setNight] = useState(() =>
    initialNight && isReportableNight(initialNight, tonight) ? initialNight : defaultReportNight(tonight, seoulHour()),
  )
  /** 밤을 직접 골랐거나 고칠 후기의 밤으로 열었으면 사진의 날짜로 바꾸지 않는다 */
  const nightTouched = useRef(Boolean(initialNight))
  const [nightFromShot, setNightFromShot] = useState(false)
  /** 사진을 찍은 밤. 지금 고른 밤과 다르고 저절로 옮기지 못했으면 옮길지 묻는다 */
  const [shotNight, setShotNight] = useState<string | null>(null)
  const chooseNight = (date: string) => {
    if (!isReportableNight(date, tonight)) return
    nightTouched.current = true
    setNightFromShot(false)
    setNight(date)
  }
  const [mine, setMine] = useState<SpotReports | null>(null)
  /** 내 후기를 받았거나 받지 못했는지. 받기 전에는 사진의 밤으로 옮길지 정하지 않는다. 좌표 후기는 받을 것이 없다 */
  const [mineSettled, setMineSettled] = useState(spotId === null)
  /** 좌표 후기의 자리. 사진을 찍은 곳으로 옮기면 바뀐다 */
  const [position, setPosition] = useState(() =>
    target.kind === "point"
      ? { lat: editing?.latitude ?? target.lat, lon: editing?.longitude ?? target.lon }
      : null,
  )
  const [movedToPhoto, setMovedToPhoto] = useState(false)
  /** 옮기지 않겠다고 답한 사진의 위치. 같은 사진으로 다시 묻지 않는다 */
  const [keptFor, setKeptFor] = useState<string | null>(null)
  /** 이 자리 둘레에 남긴 내 좌표 후기. 새로 남기면 서버가 같은 밤 1km 안의 것을 고쳐 쓰므로 미리 찾아 그 후기로 채운다 */
  const [minePlaced, setMinePlaced] = useState<PlacedReport[]>([])
  const lookupAt = target.kind === "point" && !editing && position ? `${position.lat.toFixed(4)},${position.lon.toFixed(4)}` : null
  useEffect(() => {
    if (!lookupAt) return
    const [lat, lon] = lookupAt.split(",").map(Number)
    const controller = new AbortController()
    void (async () => {
      const found: PlacedReport[] = []
      try {
        for (let page = 0; page < MINE_LOOKUP_PAGES; page += 1) {
          const result = await reportsApi.nearby({ lat, lon, radiusKm: MINE_LOOKUP_KM }, page, controller.signal)
          found.push(...result.nearby.filter((report) => report.mine))
          if (!result.hasNext) break
        }
      } catch {
        // 받지 못하면 찾은 데까지만 본다. 남기면 서버가 고쳐 쓴다
      }
      if (!controller.signal.aborted) setMinePlaced(found)
    })()
    return () => controller.abort()
  }, [lookupAt])
  /** 새로 남기면 서버가 고쳐 쓸 내 후기 */
  const merging = target.kind === "point" && !editing && position ? mergedPointReport(minePlaced, night, position) : null
  const ownPlaced = editing ?? merging
  /** 가려진 사진이 붙은 좌표 후기는 위치를 공개할 수 없다(서버가 위치를 거둔다) */
  const publicLocked = hasHiddenMedia(ownPlaced)
  const [locationPublic, setLocationPublic] = useState(() => (publicLocked ? false : (editing?.locationPublic ?? false)))
  // 고쳐 쓸 후기를 찾으면 그 후기의 공개 여부로 맞춘다
  useEffect(() => {
    if (merging) setLocationPublic(hasHiddenMedia(merging) ? false : merging.locationPublic)
    // 고쳐 쓸 후기가 바뀔 때만 맞춘다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [merging?.reportId])
  const [outcome, setOutcome] = useState<ReportOutcome | null>(null)
  const [conditions, setConditions] = useState<ReportCondition[]>([])
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  /** 파일을 올리는 차례. "올리는 중 1/3"에 쓴다. 후기를 남기는 동안은 null이다 */
  const [uploadStep, setUploadStep] = useState<{ index: number; total: number } | null>(null)
  /**
   * 후기는 남겼지만 올리지 못한 파일이 있을 때 그 후기와 지우지 못한 수. 시트를 닫지 않고 실패한 파일만 다시 올리게 한다.
   * 이때 닫으면 남긴 것으로 알린다
   */
  const [saved, setSaved] = useState<{ target: MediaTarget; removeFailed: number } | null>(null)
  const [picked, setPicked] = useState<PickedMedia[]>([])
  /** 남은 칸보다 많이 골라서 담지 못한 수. 다음에 고르면 다시 센다 */
  const [dropped, setDropped] = useState(0)
  /** 고른 파일은 하나씩 차례로 줄인다. 큰 사진 여러 장을 한꺼번에 풀면 휴대폰의 메모리가 모자란다 */
  const prepareQueue = useRef<Promise<void>>(Promise.resolve())
  const removedKeys = useRef(new Set<string>())
  const [removed, setRemoved] = useState<number[]>([])
  const [gearSets, setGearSets] = useState<GearSet[]>([])
  const [gearId, setGearId] = useState<number | null>(null)
  const gearTouched = useRef(false)
  const [gearBusy, setGearBusy] = useState(false)
  /** 시트 위의 패널에서 장비를 새로 적거나 고치는 중인지 */
  const [gearEditing, setGearEditing] = useState<number | "new" | null>(null)
  const [gearFailure, setGearFailure] = useState<string | null>(null)

  // 내가 남긴 후기와 장비 묶음을 받아 둔다. 밤을 바꾸면 그 밤의 후기로 채운다
  useEffect(() => {
    if (spotId === null) return
    const controller = new AbortController()
    reportsApi
      .list(spotId, controller.signal)
      .then((reports) => {
        setMine(reports)
        setMineSettled(true)
      })
      .catch(() => {
        // 받지 못하면 빈 채로 고른다. 남기면 서버가 고쳐 쓴다
        if (!controller.signal.aborted) setMineSettled(true)
      })
    return () => controller.abort()
  }, [spotId])
  useEffect(() => {
    gearApi
      .list()
      .then(setGearSets)
      .catch(() => {})
  }, [])
  const existing: SpotReport | null = spotId === null ? ownPlaced : myReportOn(mine, night)
  useEffect(() => {
    setOutcome(existing?.outcome ?? null)
    setConditions(existing?.conditions ?? [])
    setText(existing?.text ?? "")
    setRemoved([])
  }, [existing?.reportId, existing?.outcome, existing?.conditions, existing?.text])

  const onBusyChangeRef = useRef(onBusyChange)
  onBusyChangeRef.current = onBusyChange
  useEffect(() => {
    onBusyChangeRef.current?.(busy)
  }, [busy])
  useEffect(() => () => onBusyChangeRef.current?.(false), [])
  // 올리지 못한 파일을 남긴 채 시트가 닫히면(뒤로 가기) 후기는 남겼으므로 그렇게 알린다
  const finishRef = useRef<(() => void) | null>(null)
  useEffect(() => () => finishRef.current?.(), [])

  // 고른 파일의 작은 사진 주소는 시트를 닫을 때 놓아 준다
  const pickedRef = useRef(picked)
  pickedRef.current = picked
  useEffect(
    () => () => {
      for (const item of pickedRef.current) if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
    },
    [],
  )

  const attached = (existing?.media ?? []).filter((media) => !removed.includes(media.mediaId))
  const usable = picked.filter((item) => item.status !== "problem")
  const room = MAX_MEDIA_PER_REPORT - attached.length - usable.length
  const hasMedia = attached.length + usable.length > 0
  const firstShot = useMemo(() => picked.find((item) => item.status === "ready" && item.shot)?.shot ?? null, [picked])
  // 위치가 든 첫 사진. 좌표 후기에서만 읽어 둔다
  const photoLocation = useMemo(
    () => picked.find((item) => item.status === "ready" && item.prepared?.location)?.prepared?.location ?? null,
    [picked],
  )
  const photoKey = photoLocation ? `${photoLocation.lat},${photoLocation.lon}` : null
  const photoKm = photoLocation && position ? straightKm(position, photoLocation) : 0
  const askMove = photoLocation !== null && !movedToPhoto && keptFor !== photoKey && photoKm >= PHOTO_MOVE_MIN_KM
  const firstTakenAt = useMemo(
    () => picked.find((item) => item.status === "ready" && item.prepared?.takenAt)?.prepared?.takenAt ?? null,
    [picked],
  )
  // 찍은 날짜가 있는 사진을 붙이면 그 밤으로 옮겨 둔다. 밤을 직접 고른 뒤로는 건드리지 않는다.
  // 지금 밤이나 사진의 밤에 내 후기가 있으면 옮길 때 고른 답이 그 밤의 후기로 바뀌므로, 옮기지 않고 묻기만 한다
  useEffect(() => {
    if (nightTouched.current || !firstTakenAt || !mineSettled) return
    const target = nightOfShot(firstTakenAt, tonight)
    nightTouched.current = true
    if (!target || target === night) return
    if (myReportOn(mine, night) || myReportOn(mine, target)) {
      setShotNight(target)
      return
    }
    setNight(target)
    setNightFromShot(true)
  }, [firstTakenAt, tonight, mineSettled, mine, night])
  const suggestion = gearId === null ? suggestedGear(firstShot, gearSets) : null

  // 사진의 기종과 렌즈가 저장해 둔 묶음과 같으면 그 묶음을 골라 둔다. 직접 고른 뒤로는 건드리지 않는다
  useEffect(() => {
    if (gearTouched.current || gearId !== null) return
    const match = matchingGear(firstShot, gearSets)
    if (match) setGearId(match.gearSetId)
  }, [firstShot, gearSets, gearId])

  const update = (key: string, patch: Partial<PickedMedia>) =>
    setPicked((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)))

  const pick = (files: File[]) => {
    const accepted = files.slice(0, Math.max(0, room))
    setDropped(files.length - accepted.length)
    const items: PickedMedia[] = accepted.map((file) => ({
      key: `p${++pickSeq}`,
      name: file.name,
      kind: kindOf(file) ?? "PHOTO",
      status: "preparing",
    }))
    setPicked((current) => [...current, ...items])
    items.forEach((item, index) => {
      const file = accepted[index]
      const kind = kindOf(file)
      if (!kind) {
        update(item.key, { status: "problem", problem: "사진이나 영상만 붙일 수 있어요." })
        return
      }
      prepareQueue.current = prepareQueue.current.then(async () => {
        // 차례를 기다리는 동안 뺀 파일은 풀지 않는다
        if (removedKeys.current.has(item.key)) return
        try {
          const prepared = await (kind === "PHOTO" ? preparePhoto(file, { readLocation: spotId === null }) : prepareVideo(file))
          update(item.key, {
            status: "ready",
            prepared,
            shot: prepared.shot,
            previewUrl: URL.createObjectURL(prepared.thumb),
          })
        } catch (error) {
          update(item.key, {
            status: "problem",
            problem: error instanceof MediaProblem ? error.message : "이 파일을 열지 못했어요.",
          })
        }
      })
    })
  }
  const removePicked = (key: string) => {
    removedKeys.current.add(key)
    setDropped(0)
    setPicked((current) => {
      const item = current.find((entry) => entry.key === key)
      if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl)
      return current.filter((entry) => entry.key !== key)
    })
  }

  const createSuggested = async () => {
    if (!suggestion || gearBusy) return
    setGearBusy(true)
    setGearFailure(null)
    try {
      const created = await gearApi.create(suggestion)
      setGearSets((current) => [...current, created])
      gearTouched.current = true
      setGearId(created.gearSetId)
    } catch (error) {
      setGearFailure(error instanceof MediaFailed && error.message ? error.message : "저장하지 못했어요. 잠시 뒤에 다시 시도해 주세요.")
    } finally {
      setGearBusy(false)
    }
  }
  /** 장비 칩을 누르면 고르고, 고른 칩을 다시 누르면 고르지 않는다 */
  const toggleGear = (gearSetId: number) => {
    gearTouched.current = true
    setGearId((current) => (current === gearSetId ? null : gearSetId))
  }

  const saveGear = async (gear: Gear) => {
    if (gearBusy || gearEditing === null) return
    setGearBusy(true)
    setGearFailure(null)
    try {
      if (gearEditing === "new") {
        const created = await gearApi.create(gear)
        setGearSets((current) => [...current, created])
        setGearId(created.gearSetId)
      } else {
        const updated = await gearApi.update(gearEditing, gear)
        setGearSets((current) => current.map((set) => (set.gearSetId === updated.gearSetId ? updated : set)))
      }
      gearTouched.current = true
      setGearEditing(null)
    } catch (error) {
      setGearFailure(error instanceof MediaFailed && error.message ? error.message : "저장하지 못했어요. 잠시 뒤에 다시 시도해 주세요.")
    } finally {
      setGearBusy(false)
    }
  }
  const editGear = (target: number | "new") => {
    setGearFailure(null)
    setGearEditing(target)
  }

  const toggle = (condition: ReportCondition) =>
    setConditions((current) =>
      current.includes(condition) ? current.filter((item) => item !== condition) : [...current, condition],
    )

  const preparing = picked.some((item) => item.status === "preparing")
  /** 남기고 사진을 붙일 후기. 명소 후기는 명소와 밤으로, 좌표 후기는 남긴 뒤에 받은 후기 ID로 가리킨다 */
  const send = async (): Promise<{ spotId: number; nightDate: string } | { reportId: number }> => {
    const body = text.trim() && hasMedia ? { outcome: outcome!, conditions, text: text.trim() } : { outcome: outcome!, conditions }
    if (spotId !== null) {
      await reportsApi.save(spotId, night, body)
      return { spotId, nightDate: night }
    }
    const place: PlacedReportBody = { ...body, locationPublic: publicLocked ? false : locationPublic }
    if (editing) {
      const moved = movedToPhoto && position ? { latitude: position.lat, longitude: position.lon } : {}
      // 가려진 사진이 붙은 후기는 공개 여부를 보내지 않는다. 서버가 거둔 위치를 그대로 둔다
      const { locationPublic: _, ...withoutPublic } = place
      const updated = await reportsApi.update(editing.reportId, { ...(publicLocked ? withoutPublic : place), ...moved })
      return { reportId: updated.reportId }
    }
    const created = await reportsApi.create({ ...place, latitude: position!.lat, longitude: position!.lon, nightDate: night })
    return { reportId: created.reportId }
  }
  /** 고른 파일을 차례로 올린다. 실패한 수를 돌려준다. 파일마다 올리는 중, 올렸음, 실패를 적는다 */
  const upload = async (mediaTarget: MediaTarget, items: PickedMedia[]): Promise<number> => {
    let failed = 0
    for (const item of items) update(item.key, { upload: "waiting", progress: 0 })
    for (const [index, item] of items.entries()) {
      if (!item.prepared) continue
      setUploadStep({ index: index + 1, total: items.length })
      update(item.key, { upload: "uploading", progress: 0 })
      try {
        await mediaApi.attach(mediaTarget, item.prepared, item.kind === "PHOTO" ? gearId : null, (progress) =>
          update(item.key, { progress }),
        )
        update(item.key, { upload: "done", progress: 1 })
      } catch {
        failed += 1
        update(item.key, { upload: "failed" })
      }
    }
    setUploadStep(null)
    return failed
  }
  /** 실패한 파일이 남았으면 시트를 열어 둔 채 다시 올리게 하고, 다 올렸으면 알린다 */
  const settle = (mediaTarget: MediaTarget, uploadFailed: number, removeFailed: number) => {
    if (uploadFailed > 0) {
      setSaved({ target: mediaTarget, removeFailed })
      finishRef.current = () => onDone("partial", uploadFailed + removeFailed)
      setBusy(false)
      return
    }
    finishRef.current = null
    onDone(removeFailed > 0 ? "partial" : "saved", removeFailed)
  }
  const save = async () => {
    if (!outcome || busy || preparing || room < 0 || saved) return
    setBusy(true)
    let mediaTarget: MediaTarget
    try {
      mediaTarget = await send()
    } catch (error) {
      setBusy(false)
      onFailed(failureReason(error))
      return
    }
    let removeFailed = 0
    for (const mediaId of removed) {
      await mediaApi.remove(mediaId).catch(() => {
        removeFailed += 1
      })
    }
    const failed = await upload(
      mediaTarget,
      picked.filter((item) => item.status === "ready" && item.prepared),
    )
    settle(mediaTarget, failed, removeFailed)
  }
  /** 올리지 못한 파일만 다시 올린다 */
  const retry = async () => {
    if (!saved || busy) return
    setBusy(true)
    const failed = await upload(
      saved.target,
      picked.filter((item) => item.upload === "failed"),
    )
    settle(saved.target, failed, saved.removeFailed)
  }
  /** 닫기. 올리는 중에는 닫지 않고, 올리지 못한 파일을 남긴 채 닫으면 남긴 것으로 알린다 */
  const close = () => {
    if (busy) return
    const finish = finishRef.current
    finishRef.current = null
    if (finish) finish()
    else onClose()
  }
  const failedCount = picked.filter((item) => item.upload === "failed").length
  const locked = busy || saved !== null
  const remove = async () => {
    if (busy || saved) return
    setBusy(true)
    try {
      if (spotId !== null) await reportsApi.remove(spotId, night)
      else if (ownPlaced) await reportsApi.removeById(ownPlaced.reportId)
      onDone("removed")
    } catch (error) {
      setBusy(false)
      onFailed(failureReason(error))
    }
  }

  return (
    <Sheet title={`${name} 다녀온 밤`} onClose={close} locked={busy}>
      <div className="q">
        <div className="ql">언제 다녀왔나요?</div>
        <div className="seg" role="group" aria-label="언제 다녀왔나요?">
          {nights.map((date) => (
            <button
              key={date}
              type="button"
              aria-pressed={night === date}
              data-reported={
                myReportOn(mine, date) || (position && mergedPointReport(minePlaced, date, position)) ? "true" : undefined
              }
              disabled={nightLocked || locked}
              onClick={() => chooseNight(date)}
            >
              {pastNightName(date, tonight)}
            </button>
          ))}
          <label className="night-date" data-pressed={nights.includes(night) ? undefined : "true"}>
            <span>{nights.includes(night) ? "다른 날" : pastNightName(night, tonight)}</span>
            <input
              type="date"
              aria-label="다른 날 고르기"
              max={tonight}
              value={night}
              disabled={locked || nightLocked}
              onClick={(event) => {
                // 넓은 화면의 브라우저는 날짜 칸을 눌러도 달력을 열지 않고 글자 칸에 초점만 둔다
                try {
                  event.currentTarget.showPicker()
                } catch {
                  // 달력을 열 수 없는 브라우저는 칸에 초점을 둔 채로 고른다
                }
              }}
              onChange={(event) => chooseNight(event.target.value)}
            />
          </label>
        </div>
        {nightFromShot ? <p className="hint">사진을 찍은 밤이에요</p> : null}
        {merging ? <p className="hint merge-note">이날 밤에 1km 안에 남긴 후기가 있어서 그 후기를 고쳐요</p> : null}
        {shotNight && shotNight !== night ? (
          <p className="hint shot-night">
            {`사진은 ${pastNightName(shotNight, tonight)}에 찍었어요`}
            <button type="button" className="linkish" disabled={locked} onClick={() => chooseNight(shotNight)}>
              그날 밤으로
            </button>
          </p>
        ) : null}
      </div>
      <div className="q">
        <div className="ql">별이 보였나요?</div>
        <div className="seg" role="group" aria-label="별이 보였나요?">
          {OUTCOMES.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={outcome === item.value}
              disabled={locked}
              onClick={() => setOutcome(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <div className="q">
        <div className="ql">이런 일도 있었나요? (선택)</div>
        <div className="chips" role="group" aria-label="이런 일도 있었나요?">
          {CONDITIONS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={conditions.includes(item.value)}
              disabled={locked}
              onClick={() => toggle(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      {target.kind === "point" ? (
        <div className="q">
          <label className="switch-row">
            <span className="ql">정확한 위치 공개</span>
            <input
              type="checkbox"
              role="switch"
              className="switch"
              checked={locationPublic}
              disabled={locked || publicLocked}
              onChange={(event) => setLocationPublic(event.target.checked)}
            />
          </label>
          <p className="hint">
            {publicLocked
              ? "가려진 사진이 있어 위치를 공개할 수 없어요"
              : locationPublic
                ? "지도에 정확한 위치가 보여요"
                : "지역 이름과 대략의 거리만 보여요"}
          </p>
        </div>
      ) : null}
      <ReportMediaPicker
        attached={attached}
        picked={picked}
        room={room}
        disabled={locked}
        onPick={pick}
        onRemoveAttached={(mediaId) => setRemoved((current) => [...current, mediaId])}
        onRemovePicked={removePicked}
      />
      {dropped > 0 ? (
        <p className="hint media-dropped" role="status">{`사진과 영상은 ${MAX_MEDIA_PER_REPORT}개까지예요. ${dropped}개는 담지 못했어요.`}</p>
      ) : null}
      {askMove ? (
        <p className="hint photo-place">
          {`사진을 찍은 곳이 ${distanceText(photoKm)} 떨어져 있어요`}
          <button
            type="button"
            className="linkish"
            disabled={locked}
            onClick={() => {
              if (!photoLocation) return
              setPosition(photoLocation)
              setMovedToPhoto(true)
            }}
          >
            그곳으로 옮기기
          </button>
          <button type="button" className="linkish" disabled={locked} onClick={() => setKeptFor(photoKey)}>
            그대로 두기
          </button>
        </p>
      ) : movedToPhoto ? (
        <p className="hint photo-place">사진을 찍은 곳에 남겨요</p>
      ) : null}
      {usable.some((item) => item.kind === "PHOTO") ? (
        <div className="q">
          <div className="ql" id="report-gear-label">
            장비
          </div>
          {suggestion ? (
            <button type="button" className="gear-suggest" disabled={gearBusy || locked} onClick={() => void createSuggested()}>
              {`'${suggestion.name}' 장비로 저장`}
            </button>
          ) : null}
          <div className="chips gear-chips" role="group" aria-labelledby="report-gear-label">
            {gearSets.map((set) =>
              gearId === set.gearSetId ? (
                <span key={set.gearSetId} className="gear-chip">
                  <button type="button" aria-pressed="true" disabled={locked} onClick={() => toggleGear(set.gearSetId)}>
                    {set.name}
                  </button>
                  <button
                    type="button"
                    className="gear-chip-edit"
                    aria-label={`${set.name} 수정`}
                    disabled={locked}
                    onClick={() => editGear(set.gearSetId)}
                  >
                    <PencilIcon />
                  </button>
                </span>
              ) : (
                <button key={set.gearSetId} type="button" aria-pressed="false" disabled={locked} onClick={() => toggleGear(set.gearSetId)}>
                  {set.name}
                </button>
              ),
            )}
            <button type="button" className="gear-add" disabled={locked} onClick={() => editGear("new")}>
              + 새 장비
            </button>
          </div>
          {gearFailure && gearEditing === null ? <p className="field-error">{gearFailure}</p> : null}
          {gearEditing !== null ? (
            <GearPanel
              key={gearEditing}
              editing={gearEditing !== "new"}
              initial={gearEditing === "new" ? gearFromShot(firstShot) : gearSets.find((set) => set.gearSetId === gearEditing)}
              busy={gearBusy || locked}
              failure={gearFailure}
              onSubmit={(gear) => void saveGear(gear)}
              onCancel={() => {
                setGearEditing(null)
                setGearFailure(null)
              }}
            />
          ) : null}
        </div>
      ) : null}
      {hasMedia ? (
        <div className="q">
          <label className="ql" htmlFor="report-text">
            사진 설명 적기
          </label>
          <textarea
            id="report-text"
            className="text-input report-text-input"
            rows={4}
            maxLength={TEXT_MAX}
            value={text}
            disabled={locked}
            onChange={(event) => setText(event.target.value)}
          />
          <p className="field-note">
            {text.length}/{TEXT_MAX}
          </p>
        </div>
      ) : null}
      {room < 0 ? (
        <p className="hint media-over" role="alert">{`사진과 영상은 ${MAX_MEDIA_PER_REPORT}개까지예요. ${-room}개를 빼 주세요.`}</p>
      ) : null}
      {saved && !busy ? (
        <p className="hint upload-failed" role="alert">{`후기는 남겼어요. ${failedCount}개를 올리지 못했어요.`}</p>
      ) : null}
      <div className="actions">
        {saved ? (
          <>
            <button type="button" className="btn primary send" aria-busy={busy} disabled={busy} onClick={() => void retry()}>
              {busy ? <Progress step={uploadStep} /> : "다시 올리기"}
            </button>
            <button type="button" className="btn ghost" disabled={busy} onClick={close}>
              나중에
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn primary send"
              aria-busy={busy}
              disabled={!outcome || busy || preparing || room < 0}
              onClick={() => void save()}
            >
              {busy ? <Progress step={uploadStep} /> : existing ? "수정하기" : "남기기"}
            </button>
            {existing ? (
              <button type="button" className="btn danger" disabled={busy} onClick={() => void remove()}>
                <TrashIcon />
                삭제
              </button>
            ) : null}
          </>
        )}
      </div>
    </Sheet>
  )
}

/** 남기기 버튼 안의 진행. 도는 표시와 "올리는 중 1/3". 후기를 남기는 동안은 "남기는 중"이다 */
function Progress({ step }: { step: { index: number; total: number } | null }) {
  return (
    <>
      <span className="spinner" aria-hidden="true" />
      {step ? `올리는 중 ${step.index}/${step.total}` : "남기는 중"}
    </>
  )
}
