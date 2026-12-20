"use client"

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useAuthInit } from "@/components/auth/AuthProvider"
import { useToast } from "@/hooks/use-toast"
import { bookmarksApi } from "@/lib/api/bookmarks"
import { reportsApi } from "@/lib/api/reports"
import { authStore } from "@/lib/store/authStore"
import { buildNightView, nightLevels } from "@/lib/tonight/facts"
import type { PickedPlace } from "@/lib/tonight/geocode"
import { isUnsavedCustom, joinParts, nearbyCustomBookmark, placeKey, samePosition, travelText, unsavedPlace } from "@/lib/tonight/place"
import { ORIGIN_NAME_MAX, originLabel, resolveOrigin, roundCoordinate, toNightQuery, type Coordinates } from "@/lib/tonight/settings"
import { settingsOf, useSettings } from "@/lib/tonight/settings-store"
import { useNightAlerts } from "@/lib/tonight/use-night-alerts"
import { bellOn } from "@/lib/tonight/place-alerts"
import { usePlaceAlerts } from "@/lib/tonight/use-place-alerts"
import { eventNames, eventNightName, KOREA_MIDDLE, nextNotice, zhrText, type UpcomingEvent } from "@/lib/tonight/sky-events"
import { nightDates, nightName, windowText } from "@/lib/tonight/time"
import type { NightPlace } from "@/lib/tonight/types"
import { claimFirstGuide } from "@/lib/tonight/first-visit"
import { rankOf } from "@/lib/tonight/rank-hint"
import { useAreaName } from "@/lib/tonight/use-area-name"
import { useSkyAt } from "@/lib/tonight/use-sky-at"
import { DEFAULT_DARKER_RADIUS, roadviewUrl, routeUrl } from "@/lib/tonight/darker"
import { useDarker } from "@/lib/tonight/use-darker"
import { useUpcomingEvents } from "@/lib/tonight/use-sky-events"
import { useGeoPosition } from "@/lib/tonight/use-geo-position"
import { useIsDesktop, useIsWide } from "@/lib/tonight/use-is-desktop"
import { useNight, useNightSummary, usePrefetchNights } from "@/lib/tonight/use-night"
import { useMyWeek } from "@/lib/tonight/use-week"
import { PanelLayerContext, layerDepth, useHistoryLayers, type PanelLayer } from "@/lib/tonight/history-layers"
import { sharePath, type Entry } from "@/lib/tonight/share-url"
import { isDirectionsHref, reportEvent } from "@/lib/tonight/usage-events"
import { nextGoodNight } from "@/lib/tonight/next-night"
import { pushEnvironment } from "@/lib/tonight/push"
import type { AlertNotice } from "@/lib/tonight/alerts"
import { useNightTop } from "@/lib/tonight/use-night-top"
import { addressWithoutRef } from "@/lib/tonight/visit-ref"
import { withAbout, type EntryPreview } from "@/lib/tonight/spot-page"
import { closedOn, entryDateOf, entryPlaceOf, fetchSpotWeek, fetchWeek, nightPlaceOf, placeOnNight, type WeekPlace } from "@/lib/tonight/week"
import { patternText } from "@/lib/tonight/wording"
import { plansApi } from "@/lib/api/plans"
import { plannedDepartLine, planFor } from "@/lib/tonight/plans"
import { usePlans } from "@/lib/tonight/use-plans"
import { AccountButton } from "./account-button"
import { FeedbackSheet } from "./feedback-sheet"
import { FeedbackCard, PlanCards } from "./plan-cards"
import { PlanSheet, type PlanTarget } from "./plan-sheet"
import {
  BellIcon,
  BookmarkIcon,
  CalendarIcon,
  CameraIcon,
  ChevronIcon,
  CloseIcon,
  ExternalIcon,
  FeedTabIcon,
  FlaskIcon,
  MapTabIcon,
  MeteorIcon,
  PinIcon,
  SettingsIcon,
  StarIcon,
  TonightTabIcon,
} from "./icons"
import { MapPanel } from "./map/map-panel"
import { MySection } from "./my-section"
import { NightPicker } from "./night-picker"
import { OriginSheet } from "./origin-sheet"
import { NightError, NightSkeleton } from "./night-status"
import { FirstGuideSheet } from "./first-guide-sheet"
import { GuideLinks } from "./guide-links"
import { GuideSheet } from "./guide-sheet"
import { WhyWindowSheet } from "./why-window-sheet"
import { LoginSheet } from "./login-sheet"
import { MoonSheet } from "./moon-sheet"
import { NicknameSheet } from "./nickname-sheet"
import { PasswordSheet } from "./password-sheet"
import { WithdrawSheet } from "./withdraw-sheet"
import { PickSky, placeSkyState } from "./pick-sky"
import { DarkerPanel } from "./darker-panel"
import { ClosureSheet, type ClosureTarget } from "./closure-sheet"
import { CandidateStrip } from "./candidate-strip"
import { PlaceView } from "./place-view"
import { ReportSheet, type ReportTarget } from "./report-sheet"
import { MediaSheet } from "./media-sheet"
import { GearSheet } from "./gear-sheet"
import { ProfileScreen } from "./profile-screen"
import { ReviewsScreen } from "./reviews-screen"
import { ReviewFeed } from "./review-feed"
import type { PlacedReport, SpotReport } from "@/lib/tonight/reports"
import { slidesOf, type GalleryItem } from "@/lib/tonight/photo-summary"
import { photoSummaries } from "@/lib/tonight/use-photo-summary"
import type { ReviewsTarget } from "@/lib/tonight/report-map"
import { useNearbyCount, useRecentReports } from "@/lib/tonight/use-paged-reports"
import { PlaceRow } from "./place-row"
import { Rating } from "./rating"
import { SavePlaceSheet } from "./save-place-sheet"
import { SettingsSheet } from "./settings-sheet"
import { Sheet } from "./sheet"
import { SourcesSheet } from "./sources-sheet"
import { NightCandidates, NightCard, type CardExtras } from "./tonight-view"
import { NextNightLine } from "./next-night"
import { WeekOutlook } from "./week-outlook"
import "./tonight.css"
import "./plan.css"

type SheetKind = "settings" | "origin" | "sources" | "save" | "week" | "login" | "guide" | "moon" | "nickname" | "password" | "withdraw" | "report" | "media" | "gear" | "firstGuide" | "closure" | "why" | "plan" | "feedback"

/** 로그인 창을 열 때 하려던 일. 로그인하면 이어서 한다 */
type AfterLogin =
  | { kind: "saveSpot"; spotId: number; name: string }
  | { kind: "savePick" }
  | { kind: "report"; spotId: number; name: string }
  | { kind: "pointReport"; lat: number; lon: number; name: string }
  | { kind: "alerts" }
  /** 다음 좋은 밤 줄의 알림 받기. 그 밤의 가장 좋은 곳을 북마크하고 알림을 켠다 */
  | { kind: "nextNightAlert"; place: AlertTarget | null }
  /** 장소 화면의 "이날 밤에 가기". 로그인하면 그 장소와 밤으로 돌아와 계획 시트를 연다 */
  | { kind: "plan"; place: NightPlace; date: string; evaluated: boolean }
  | { kind: "none" }

/** 다음 좋은 밤 줄에서 알림을 켤 때 북마크할 곳. 소셜 로그인으로 떠났다 돌아와도 남게 값만 든다 */
interface AlertTarget {
  name: string
  spotId?: number
  latitude: number
  longitude: number
  address?: string
  saved: boolean
}

/**
 * 소셜 로그인으로 페이지를 떠났다 돌아올 때 이어 갈 것. 떠나기 직전에 sessionStorage에 남기고, 돌아와서 한 번 읽고 지운다.
 * 보던 탭과 밤, 카드에 띄운 장소, 지도에서 고른 위치와 하려던 일이다.
 */
const RESUME_KEY = "bb.resumeAfterLogin"
/** 소셜로 방금 가입하고 돌아왔다는 표시. 콜백 페이지(app/oauth/callback)가 남기고, 첫 화면이 한 번 읽고 지운다 */
const WELCOME_KEY = "bb.welcome"
const WITHDRAWN_TOAST = { title: "탈퇴했어요", description: "계정과 북마크를 지웠어요." }
/** 더 어두운 곳 찾기 모드의 기준 자리와, 모드를 켜기 전에 보던 것 */
interface Finder {
  origin: Coordinates
  /** 기준 자리의 이름. 명소 이름이거나 "OO 근처"다 */
  name: string
  from: { kind: "pick"; pick: PickedPlace } | { kind: "spot"; key: string }
}
interface Resume {
  tab: Tab
  date: string | null
  detailKey: string | null
  detailSpotId: number | null
  pick: PickedPlace | null
  after: AfterLogin | null
}
/**
 * 목록, 지도, 후기 가운데 무엇을 보는지. 넓은 화면에서는 지도가 늘 왼쪽에 있어 지도 탭이 없다.
 * 후기 탭은 브라우저 기록을 한 칸 쌓아서, 뒤로 가면 그 전에 보던 탭으로 돌아간다
 */
type Tab = "tonight" | "map" | "feed"

/**
 * 장소 화면에 띄운 장소. 새로 고쳐도 같은 장소를 같은 모습으로 다시 띄우려고 sessionStorage에 남긴다.
 * 장소 화면은 주소를 바꾸지 않고 메모리에만 있어서, 새로 고치면 그 밤의 1위 명소가 대신 떴다.
 * 장소 화면을 연 기록 칸에서 새로 고칠 때만 되살린다. 그 칸은 새로 고쳐도 브라우저가 들고 있어 뒤로 가기가 그대로 장소 화면을 닫는다
 */
const DETAIL_KEY = "bb.detail"
/** 이보다 오래 지난 장소 화면은 되살리지 않는다. 그사이 밤이 바뀌었을 수 있다 */
const DETAIL_TTL_MS = 6 * 60 * 60 * 1000
interface StoredDetail {
  /** 장소 화면을 열기 전에 보던 탭. 뒤로 가면 이리로 돌아간다 */
  from: Tab | null
  date: string | null
  detailKey: string
  detailSpotId: number | null
  snapshot: NightPlace
  savedAt: number
}

/** 저장하는 좌표의 자릿수. 소수 다섯째 자리는 약 1m다 */
const roundPosition = (value: number) => Math.round(value * 1e5) / 1e5
/** 이미 저장한 곳이라 백엔드가 막았는지(409). 같은 명소, 또는 50m 안의 직접 고른 위치다 */
const isConflict = (error: unknown) => (error as { response?: { status?: number } } | null)?.response?.status === 409

/** 좌표로 들어온 자리의 지역 이름을 아직 모를 때 부르는 이름 */
const ENTRY_UNNAMED = "공유받은 위치"

/** 주소로 들어온 장소를 여는 단계. 그 장소의 이번 주를 받는 중이거나, 그 밤의 추천이 오기를 기다린다 */
type EntryStep = { status: "fetching" } | { status: "waiting"; date: string; place: WeekPlace }

/**
 * 메인 화면. 설정과 출발 위치를 읽어 오늘 밤 추천을 받고, 탭에 따라 화면을 바꾼다.
 * `entry`가 있으면(`/s/...`, `/at/...` 주소로 들어오면) 그 장소의 그 밤을 장소 화면에 띄우고 시작한다.
 *
 * `initial`은 서버가 기본 기준으로 미리 받아 둔 그 명소의 첫 장소 화면이다(`/s/...`에만 있다). 주소의 장소를 여는 동안
 * 기다리는 그림 대신 이것을 그려서, 서버가 보낸 HTML에 장소 화면이 들어 있고 검색 로봇도 읽는다. 앱이 같은 밤의 추천을
 * 받으면 같은 키의 장소 화면이 이어받으므로 다시 그려지지 않고 값만 바뀐다(백엔드 docs/decisions.md 2026-12-15).
 */
export function TonightApp({ entry = null, initial = null }: { entry?: Entry | null; initial?: EntryPreview | null } = {}) {
  const settingsState = useSettings()
  const settings = useMemo(() => settingsOf(settingsState), [settingsState])
  const isAuthenticated = authStore((state) => state.isAuthenticated)
  const nickname = authStore((state) => state.user?.nickname ?? "")
  const authProvider = authStore((state) => state.user?.authProvider)
  const { isInitializing } = useAuthInit()
  const { toast } = useToast()
  const alerts = useNightAlerts(isAuthenticated, settings, settingsState.hydrated && !isInitializing)
  const router = useRouter()
  /** 내 계획 목록. 계획을 세우거나 의견을 남기면 값을 올려 다시 받는다 */
  const [planRevision, setPlanRevision] = useState(0)
  const plans = usePlans(isAuthenticated && !isInitializing, planRevision)
  /** 방금 세운 계획. 장소 화면 아래 막대의 별을 한 번 켜고 지운다 */
  const [freshPlanId, setFreshPlanId] = useState<number | null>(null)
  const planList = plans.status === "ready" ? plans.list : null
  /** 계획 시트에 띄운 장소와 밤 */
  const [planTarget, setPlanTarget] = useState<PlanTarget | null>(null)
  /** 첫 화면에서 이번 방문에 답했거나 넘긴 다녀온 밤 계획. 다시 받기 전까지 감춘다 */
  const [answeredPlans, setAnsweredPlans] = useState<number[]>([])
  /** 로그인하고 돌아와 장소 화면에서 다시 골라 둘 밤. 장소 화면이 그 장소를 띄우면 한 번 쓰고 비운다 */
  const [pendingPlanNight, setPendingPlanNight] = useState<{ place: NightPlace; date: string } | null>(null)
  // 저장된 토큰이 있으면 시작할 때의 재발급이 끝난 뒤에 추천을 받는다. 그래야 내 장소가 처음부터 들어간다.
  const hadToken = useRef<boolean | null>(null)
  if (hadToken.current === null) hadToken.current = authStore.getState().accessToken !== null

  useEffect(() => {
    void useSettings.persist.rehydrate()
  }, [])

  useEffect(() => {
    document.documentElement.dataset.red = settings.redScreen ? "1" : "0"
  }, [settings.redScreen])

  // 길찾기 링크를 누른 것을 센다. 장소 카드, 체험 시설, 더 어두운 곳 찾기의 길찾기가 모두 카카오맵의 같은 주소라 한 곳에서 본다
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null
      if (link && isDirectionsHref(link.getAttribute("href"))) reportEvent("DIRECTIONS")
    }
    document.addEventListener("click", onClick, true)
    return () => document.removeEventListener("click", onClick, true)
  }, [])

  const geo = useGeoPosition(settingsState.hydrated && settings.origin.kind === "gps")
  const origin = resolveOrigin(settings.origin, geo.position)
  const originLat = origin?.lat ?? null
  const originLon = origin?.lon ?? null
  const query = useMemo(
    () => toNightQuery(settings, originLat !== null && originLon !== null ? { lat: originLat, lon: originLon } : null),
    [settings, originLat, originLon],
  )

  /** 고른 밤. null이면 오늘 밤이다 */
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  /** 오늘 밤의 날짜. 서버가 정한다(새벽 4시 전에는 전날). 오늘 밤 추천을 처음 받을 때 알게 된다 */
  const [knownTonight, setKnownTonight] = useState<string | null>(null)
  const isDesktop = useIsDesktop()
  /** 후보 목록이 장소 카드 옆에 제 칸을 가지는 너비인지 */
  const isWide = useIsWide()
  const [chosenTab, setChosenTab] = useState<Tab>("tonight")
  /** 좁은 화면에서 장소 화면 위의 후보 줄로 아래의 후보 목록을 펼친 때. 바뀔 때마다 목록을 다 펼친다 */
  const [expandCandidatesAt, setExpandCandidatesAt] = useState(0)
  // 넓은 화면에서는 지도가 늘 왼쪽에 있어서 지도 탭이 없다
  const tab: Tab = isDesktop && chosenTab === "map" ? "tonight" : chosenTab
  /** 모바일 지도에서 누른 표식의 장소 */
  const [peekKey, setPeekKey] = useState<string | null>(null)
  /** 지도의 빈 곳을 누르거나 검색해서 고른 위치. 출발 위치로 삼거나 내 장소로 저장할 수 있다 */
  const [pick, setPick] = useState<PickedPlace | null>(null)
  // 현재 위치가 어디로 잡혔는지 이름으로 보여 준다. 추천 요청과 같이 1km로 줄인 좌표만 서버로 보낸다
  const gpsArea = useAreaName(
    settings.origin.kind === "gps" && geo.position
      ? { lat: roundCoordinate(geo.position.lat), lon: roundCoordinate(geo.position.lon) }
      : null,
  )
  /** 빈 곳을 눌러 고른 위치가 어느 지역인지 */
  const originText = originLabel(settings.origin, geo.position, gpsArea)
  const pickArea = useAreaName(pick?.source === "map" ? pick : null)
  const pickName = pick ? (pick.name ?? (pickArea ? `${pickArea} 근처` : "고른 위치")) : ""
  const pickSky = useSkyAt(pick)
  /** 고른 자리가 한국 밖이면 밤 평가와 북마크, 후기를 쓸 수 없어 하늘 밝기만 보여 준다 */
  const pickAbroad = pickSky?.status === "ready" && pickSky.sky.supported === false
  /** 목록이나 지도에서 골라 카드에 띄운 장소의 키. null이면 그 밤에 가장 좋은 곳을 보여준다 */
  const [detailKey, setDetailKey] = useState<string | null>(null)
  /** 고른 명소의 ID. 저장하거나 빼면 장소의 키가 바뀌므로(SPOT과 BOOKMARK) 명소 ID로도 찾는다 */
  const [detailSpotId, setDetailSpotId] = useState<number | null>(null)
  /** 장소 화면에 띄운 장소를 열 때의 값. 그 밤의 추천에 없는 내 장소(이동 시간 한도 밖)도 열 수 있게 들고 있는다 */
  const [detailSnapshot, setDetailSnapshot] = useState<NightPlace | null>(null)
  /** 넓은 화면의 지도를 옮겨 보여 줄 곳. 목록에서 장소를 누르면 그쪽으로 간다 */
  const [mapFocus, setMapFocus] = useState<(Coordinates & { at: number }) | null>(null)
  /**
   * 지도의 더 어두운 곳 찾기 모드. 켜져 있으면 지도가 장소 표식을 숨기고 기준 자리와 찾은 곳만 보여 준다.
   * 나갈 때 보던 명소나 자리로 돌아가려고 어디서 켰는지를 함께 들고 있는다
   */
  const [finder, setFinder] = useState<Finder | null>(null)
  const [darkerRetry, setDarkerRetry] = useState(0)
  /** 찾는 범위(km). 모드를 다시 켜도 마지막에 고른 범위로 찾는다 */
  const [darkerRadius, setDarkerRadius] = useState(DEFAULT_DARKER_RADIUS)
  const darker = useDarker(finder?.origin ?? null, darkerRadius, darkerRetry)
  /** 내 장소가 바뀐 횟수. 목록의 내 장소 묶음이 이번 주를 다시 받는다 */
  const [myRevision, setMyRevision] = useState(0)
  /** 저장하거나 빼는 중인 장소의 키. 추천을 다시 받을 때까지 버튼을 잠근다 */
  const [savingKey, setSavingKey] = useState<string | null>(null)
  /**
   * 이번에 북마크를 뺀 곳. 추천에 들지 않는 곳(직접 고른 위치, 이동 시간 한도 밖의 명소)도 지도에 표식을 남겨 둔다.
   * `date`의 밤 값은 뺄 때의 것이고, 다른 밤은 그곳의 이번 주(`week`)로 채운다. 새로 고치면 사라진다.
   */
  const [released, setReleased] = useState<Array<{ place: NightPlace; date: string; week: WeekPlace | null }>>([])
  /** 장소 화면의 날짜 칸에서 고른 밤. `key`는 그 장소 화면의 키라, 장소나 후보 목록의 밤이 바뀌면 저절로 버려진다 */
  const [placeNight, setPlaceNight] = useState<{ key: string; date: string } | null>(null)
  const [sheet, setSheet] = useState<SheetKind | null>(null)
  /** 경고창으로 띄운 막힌 명소 */
  const [closure, setClosure] = useState<ClosureTarget | null>(null)
  /** 로그인 창을 열면서 미뤄 둔 일 */
  const [afterLogin, setAfterLogin] = useState<AfterLogin | null>(null)
  /** 후기 시트를 연 명소나 자리. 남기거나 지우면 `reportRevision`을 늘려 후기 카드, 후기 화면, 지도의 후기를 다시 받는다 */
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null)
  const [reportRevision, setReportRevision] = useState(0)
  /** 후기 화면을 연 곳. 장소 화면과 시트 사이의 층이라 그 위로 후기 시트와 큰 사진이 열린다 */
  const [reviewsTarget, setReviewsTarget] = useState<ReviewsTarget | null>(null)
  /** 후기의 위치 보기로 지도에 찍은 자리. 지도의 다른 곳을 고르면 지운다 */
  const [reportMark, setReportMark] = useState<Coordinates | null>(null)
  /** 위치 보기로 지도를 옮겨 갈 곳. 좁은 화면에서는 지도 탭이 열리면서 이리로 간다 */
  const [reportFocus, setReportFocus] = useState<(Coordinates & { at: number; zoom: number }) | null>(null)
  /** 후기 탭을 한 번이라도 열었는지. 연 뒤로는 최근 후기를 들고 있어서, 장소 화면에 다녀와도 받은 쪽과 스크롤이 그대로다 */
  const [feedSeen, setFeedSeen] = useState(false)
  /** 후기 탭을 보면서 탭을 다시 누른 횟수. 처음부터 다시 받는다 */
  const [feedRefresh, setFeedRefresh] = useState(0)
  const feed = useRecentReports(feedSeen, reportRevision + feedRefresh)
  /** 후기 탭의 기록 칸을 쌓았는지와 그 전에 보던 탭 */
  const feedOpen = useRef(false)
  const feedFrom = useRef<Tab>("tonight")
  /** 프로필을 열어 둔 회원. 후기 화면 위에 덮인다 */
  const [profileMember, setProfileMember] = useState<number | null>(null)
  // 프로필의 후기에서 장소 화면을 받아 오는 중인 후기. 화면이 닫히거나 밤이 바뀌면 받던 것을 버리려고 번호를 센다
  const [openingReport, setOpeningReport] = useState<number | null>(null)
  const openingTicket = useRef(0)
  const listDate = useRef<string | undefined>(undefined)
  /** 크게 연 후기의 사진이나 영상 */
  const [mediaView, setMediaView] = useState<{ items: GalleryItem[]; index: number } | null>(null)
  // 후기를 남기거나 고치거나 지우면 받아 둔 사진 요약을 잊는다. 보이는 장소와 줄이 다시 묻는다
  const summaryRevision = useRef(reportRevision)
  useEffect(() => {
    if (summaryRevision.current === reportRevision) return
    summaryRevision.current = reportRevision
    photoSummaries.clear()
  }, [reportRevision])
  /** 소셜 로그인에서 돌아와 아직 하지 못한 일. 로그인 확인이 끝나면 한다 */
  const [resumed, setResumed] = useState<AfterLogin | null>(null)
  /** 소셜로 방금 가입해서 닉네임을 정하게 해야 하는지. 로그인 확인이 끝나면 닉네임 시트를 연다 */
  const [welcome, setWelcome] = useState(false)
  /** 닉네임 시트를 처음 정하는 모양(기본 닉네임 그대로 시작할 수 있는)으로 열었는지 */
  const [nicknameWelcome, setNicknameWelcome] = useState(false)
  /** 첫 닉네임 시트에 밀려 미룬 일(고른 위치 저장, 후기). 시트를 닫으면 이어서 연다 */
  const afterWelcome = useRef<AfterLogin | null>(null)
  // 소셜 회원은 제공자에 다시 로그인한 뒤 서버가 ?withdrawn=1이나 ?withdrawal=failed를 붙여 첫 화면으로 돌려보낸다
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const withdrawn = params.get("withdrawn") === "1"
    const failed = params.get("withdrawal") === "failed"
    if (!withdrawn && !failed) return
    params.delete("withdrawn")
    params.delete("withdrawal")
    const rest = params.toString()
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest ? `?${rest}` : ""}${window.location.hash}`)
    if (withdrawn) {
      authStore.getState().logout()
      toast(WITHDRAWN_TOAST)
    } else {
      toast({
        title: "탈퇴하지 못했어요",
        description: "가입할 때 쓴 계정으로 다시 시도해 주세요.",
        variant: "destructive",
      })
    }
    // 돌아온 뒤 한 번만 하면 된다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  /** 소셜 가입에서 막 돌아왔는지. 첫 닉네임 시트가 뜰 것이라 첫 방문 안내를 겹쳐 띄우지 않는다 */
  const welcomed = useRef(false)
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(WELCOME_KEY) === "1") {
        reportEvent("SIGNUP_DONE")
        setWelcome(true)
        welcomed.current = true
      }
      window.sessionStorage.removeItem(WELCOME_KEY)
    } catch {
      // 저장소를 쓸 수 없으면 계정 메뉴에서 바꾸면 된다
    }
  }, [])
  /** 소셜 로그인에서 돌아와 떠나기 전의 화면을 되살렸는지. 그때는 새로 고치기 전의 장소 화면을 되살리지 않는다 */
  const resumedFromLogin = useRef(false)
  // 소셜 로그인에서 돌아왔으면 떠나기 전의 화면으로 되돌린다
  useEffect(() => {
    let saved: Resume | null = null
    try {
      const raw = window.sessionStorage.getItem(RESUME_KEY)
      window.sessionStorage.removeItem(RESUME_KEY)
      saved = raw ? (JSON.parse(raw) as Resume) : null
    } catch {
      saved = null
    }
    if (!saved) return
    resumedFromLogin.current = true
    setChosenTab(saved.tab === "map" ? "map" : "tonight")
    setSelectedDate(saved.date)
    setDetailKey(saved.detailKey)
    setDetailSpotId(saved.detailSpotId)
    setPick(saved.pick)
    setResumed(saved.after ?? { kind: "none" })
  }, [])

  const locating = geo.status === "checking" || geo.status === "locating"
  const ready = settingsState.hydrated && !locating && (!hadToken.current || !isInitializing)
  /** 주소로 들어온 장소. 처음 볼 밤을 정할 때까지 추천을 받지 않아서, 오늘 밤을 받았다가 그 밤으로 바뀌지 않게 한다 */
  const [entryStep, setEntryStep] = useState<EntryStep | null>(entry ? { status: "fetching" } : null)
  /** 주소의 명소를 여는 동안 보여 줄, 서버가 그려 둔 장소 화면 */
  const entryPreview =
    entryStep && entry?.kind === "spot" && initial?.place.spotId === entry.spotId ? initial : null
  const night = useNight(selectedDate, query, ready && entryStep?.status !== "fetching")
  const data = night.data
  listDate.current = data?.date
  // 밤 고르기에 그릴 밤마다의 등급. 추천과 따로 받아서, 늦게 오거나 받지 못해도 추천을 막지 않는다
  const nightSummary = useNightSummary(query, ready)
  const levels = useMemo(
    () => nightLevels(nightSummary.summary, night.stale ? null : data),
    [nightSummary.summary, night.stale, data],
  )
  // 별 보기 어려운 밤이면 이번 주에서 다음 좋은 밤을 고른다. 밤 요약을 받기 전에는 고르지 않는다(lib/tonight/next-night.ts)
  const nextNight = useMemo(() => {
    if (!data || nightSummary.summary === null) return null
    return nextGoodNight(nightSummary.summary.nights.map((item) => item.date), data.date, levels)
  }, [data, nightSummary.summary, levels])
  const nextTop = useNightTop(nextNight?.kind === "found" ? nextNight.date : null, query)
  /** 다음 좋은 밤 줄의 알림 받기에서 켤 수 없는 사정. 아이폰 사파리 탭이면 홈 화면에 추가하는 법이다 */
  const [nextAlertNotice, setNextAlertNotice] = useState<AlertNotice | null>(null)
  const [nextAlertBusy, setNextAlertBusy] = useState(false)
  /** 다음 좋은 밤 줄에서 알림을 켠 곳(좌표). 그 밤의 추천을 다시 받기 전에도 북마크한 곳으로 보고 버튼을 거둔다 */
  const [nextAlertedAt, setNextAlertedAt] = useState<string | null>(null)
  // 밤 고르기의 칸에 붙일 유성우와 월식. 밤 요약에 이름만 온다
  const nightEvents = useMemo(() => eventNames(nightSummary.summary?.nights ?? []), [nightSummary.summary])
  /** 내 장소가 바뀌면 후보가 달라지므로 추천과 밤마다의 등급을 함께 다시 받는다 */
  const reloadNights = () => {
    night.reload()
    nightSummary.reload()
    setMyRevision((value) => value + 1)
  }
  /**
   * 내 장소의 이번 주. 목록의 내 장소 묶음이 그리고, 검색하거나 지도에서 고른 위치가 이미 북마크한 곳인지도 이것으로 본다.
   * 그 밤의 추천에는 이동 시간 한도 밖의 북마크가 빠지므로 추천으로는 알 수 없다.
   * 다시 받는 동안에는 쓰지 않는다. 방금 뺀 북마크가 남아 있어 저장된 곳으로 보일 수 있다
   */
  const mine = useMyWeek(true, query, myRevision)
  const myPlaces = mine.status === "ready" ? (mine.week?.places ?? []) : []
  /** 고른 위치에서 50m 안에 이미 북마크한 직접 고른 위치. 백엔드가 같은 기준으로 두 번째 저장을 막는다 */
  const savedNear = (position: Coordinates): WeekPlace | null => nearbyCustomBookmark(myPlaces, position)
  /** 북마크한 곳마다 좋은 밤 알림을 받는지. 북마크를 더하거나 빼면 다시 받는다 */
  const placeAlerts = usePlaceAlerts(isAuthenticated, String(myRevision))
  /** 종을 눌러 바꾸는 중인 장소의 키 */
  const [bellKey, setBellKey] = useState<string | null>(null)

  const tonightDate = knownTonight ?? (selectedDate === null && data ? data.date : null)
  useEffect(() => {
    if (tonightDate && tonightDate !== knownTonight) setKnownTonight(tonightDate)
  }, [tonightDate, knownTonight])

  const dates = useMemo(() => (tonightDate ? nightDates(tonightDate) : []), [tonightDate])
  // 보고 있는 밤을 받은 뒤에 다른 밤들을 미리 받아 둔다. 요일을 누르면 기다리지 않고 바뀐다
  usePrefetchNights(dates, query, data !== null && !night.loading && !night.stale && !night.error, myRevision)
  const shownDate = selectedDate ?? tonightDate
  const listed = data?.places ?? []
  // 북마크를 뺀 곳 가운데 그 밤의 추천에 없는 곳을 그 밤의 값으로 더한다. 그 밤 값을 모르면 아직 그리지 않는다
  const places = data
    ? [
        ...listed,
        ...released.flatMap(({ place, date, week }) => {
          if (listed.some((item) => samePosition(item, place))) return []
          if (date === data.date) return [place]
          const night = week?.nights.find((item) => item.date === data.date)
          return week && night ? [placeOnNight(place, week, night)] : []
        }),
      ]
    : listed
  const findPlace = (key: string | null) => (key ? (places.find((place) => placeKey(place) === key) ?? null) : null)
  const detailPlace =
    findPlace(detailKey) ??
    (detailKey !== null && detailSpotId !== null ? (places.find((place) => place.spotId === detailSpotId) ?? null) : null) ??
    (detailKey !== null && detailSnapshot && placeKey(detailSnapshot) === detailKey
      ? // 북마크를 빼거나 다시 하면 ID가 바뀐다. 같은 자리의 장소가 추천에 있으면 그것을, 없으면 들고 있던 모습을 보여 준다
        (places.find((place) => samePosition(place, detailSnapshot)) ?? detailSnapshot)
      : null)
  const peekPlace = findPlace(peekKey)
  // 지도에서 누른 장소도 빈 곳을 눌렀을 때처럼 하늘 밝기를 보여 준다
  const peekSkyAt = useSkyAt(peekPlace ? { lat: peekPlace.latitude, lon: peekPlace.longitude } : null)
  const peekSky = peekPlace ? placeSkyState(peekPlace, peekSkyAt) : null
  // 추천을 다시 받았으면 저장 버튼을 푼다
  useEffect(() => {
    setSavingKey(null)
  }, [data])
  const topPlace = data ? buildNightView(data).top : null
  const topKey = topPlace ? placeKey(topPlace) : null
  /** 카드에 떠 있는 장소의 키. 고른 곳이 없으면 가장 좋은 곳이다. 저장한 뒤에는 처음 고른 키와 다르다 */
  const shownKey = detailPlace ? placeKey(detailPlace) : topKey
  const shownNightName = data && tonightDate ? nightName(data.date, tonightDate) : "오늘 밤"

  /**
   * 장소 카드가 스크롤되는 곳. 좁은 화면에서는 페이지 전체가 움직이고, PC에서는 페이지를 고정한 채 오른쪽 패널이,
   * 패널이 카드와 목록 두 칸으로 나뉘는 넓은 화면에서는 카드의 칸이 움직인다.
   */
  const panelRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLElement>(null)
  const scroller = () => (isWide ? cardRef.current : panelRef.current)
  const scrollPosition = () => (isDesktop ? (scroller()?.scrollTop ?? 0) : window.scrollY)
  const scrollPanelTo = (top: number, smooth = false) => {
    const target = isDesktop ? scroller() : window
    target?.scrollTo({ top, behavior: smooth ? "smooth" : "auto" })
  }
  /** 장소를 고를 때 화면이 스크롤돼 있던 위치와 보고 있던 탭. 뒤로 가면 그 자리를 다시 보여준다 */
  const listScroll = useRef<number | null>(null)
  const cameFrom = useRef<Tab | null>(null)
  const scrollToRestore = useRef<number | null>(null)
  const detailOpen = useRef(false)
  detailOpen.current = detailKey !== null
  /** 장소 화면에 떠 있는 것이 주소로 들어와 띄운 장소인지 */
  const entryShown = useRef(false)

  // 장소 화면과 시트는 열 때 브라우저 기록을 한 칸씩 쌓는다. 휴대폰의 뒤로 가기가 사이트를 떠나지 않고 맨 위의 것을 닫는다.
  // 시트는 화면을 거의 다 덮어서, 뒤로 가기로 닫히지 않으면 사이트를 나가 버리기 쉽다
  const layers = useHistoryLayers((layer) => {
    // 후기의 사진을 올리는 동안은 뒤로 가기로 시트를 닫지 않는다. 닫으면 올리던 것이 끊긴다
    if (layer === "sheet" && reportBusy.current) return false
    if (layer === "panel") {
      const panel = panelBack.current
      panelBack.current = null
      panel?.onBack()
      return
    }
    cancelOpening()
    if (layer === "sheet") setSheet(null)
    else if (layer === "profile") setProfileMember(null)
    else if (layer === "reviews") setReviewsTarget(null)
    else if (layer === "finder") endFinder()
    else if (layer === "mapfull") setMapFull(false)
    else if (layer === "feed") {
      feedOpen.current = false
      setChosenTab(feedFrom.current)
    } else leaveDetail(true)
  })
  /** 후기 시트가 남기거나 올리는 중인지 */
  const reportBusy = useRef(false)
  /** 시트 위에 떠 있는 패널과 그 패널을 닫을 함수. 패널은 한 번에 하나만 뜬다 */
  const panelBack = useRef<{ token: number; onBack: () => void } | null>(null)
  const panelSeq = useRef(0)
  const panelLayer = useMemo<PanelLayer>(
    () => ({
      open: (onBack) => {
        const token = ++panelSeq.current
        panelBack.current = { token, onBack }
        layers.open("panel")
        return token
      },
      close: (token) => {
        if (panelBack.current?.token !== token) return
        panelBack.current = null
        layers.close("panel")
      },
    }),
    [layers],
  )
  const cancelOpening = () => {
    openingTicket.current += 1
    setOpeningReport(null)
  }
  // 장소 화면을 연 칸에서 새로 고쳤으면 그 장소를 다시 띄운다. 주소로 들어왔거나 소셜 로그인에서 돌아왔으면 그쪽을 따른다
  useEffect(() => {
    if (entry || resumedFromLogin.current || layerDepth(window.history.state) < 1) return
    let saved: StoredDetail | null = null
    try {
      const raw = window.sessionStorage.getItem(DETAIL_KEY)
      saved = raw ? (JSON.parse(raw) as StoredDetail) : null
    } catch {
      saved = null
    }
    if (!saved?.snapshot || !saved.detailKey || Date.now() - saved.savedAt > DETAIL_TTL_MS) return
    cameFrom.current = saved.from
    listScroll.current = 0
    setChosenTab("tonight")
    setSelectedDate(saved.date)
    setDetailKey(saved.detailKey)
    setDetailSpotId(saved.detailSpotId)
    setDetailSnapshot(saved.snapshot)
    setMapFocus({ lat: saved.snapshot.latitude, lon: saved.snapshot.longitude, at: Date.now() })
    layers.restore("detail")
    // 들어올 때 한 번만 본다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // 사이트에 들어오면 "처음 별 보러 간다면" 안내를 띄운다. 다시 보지 않기를 골랐거나 이번 방문에 이미 띄웠으면 띄우지 않는다.
  // 위에서 장소 화면을 되살린 뒤에 열어야 기록 칸이 그 위에 쌓인다.
  // 소셜 로그인에서 돌아왔을 때는 이어서 할 일이나 닉네임 시트가 먼저다. 떠나기 전에 이미 본 방문이기도 하다
  useEffect(() => {
    if (resumedFromLogin.current || welcomed.current) return
    const storeOf = (name: "localStorage" | "sessionStorage"): Storage | null => {
      try {
        return window[name]
      } catch {
        return null
      }
    }
    if (claimFirstGuide(storeOf("localStorage"), storeOf("sessionStorage"))) showSheet("firstGuide")
    // 들어올 때 한 번만 본다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // 띄운 장소를 남겨 둔다. 그 밤의 추천에서 찾은 모습을 먼저 쓰고, 없으면 열 때 들고 있던 모습을 쓴다
  const storedPlace = detailKey !== null ? (detailPlace ?? detailSnapshot) : null
  useEffect(() => {
    try {
      if (!storedPlace) {
        if (detailKey === null) window.sessionStorage.removeItem(DETAIL_KEY)
        return
      }
      const stored: StoredDetail = {
        from: cameFrom.current,
        date: selectedDate,
        detailKey: placeKey(storedPlace),
        detailSpotId: storedPlace.spotId ?? null,
        snapshot: storedPlace,
        savedAt: Date.now(),
      }
      window.sessionStorage.setItem(DETAIL_KEY, JSON.stringify(stored))
    } catch {
      // 저장소를 쓸 수 없으면 새로 고칠 때 그 밤의 1위부터 본다
    }
  }, [storedPlace, detailKey, selectedDate])
  /** 명소나 지도에서 고른 자리의 후기 화면을 연다. 브라우저 기록을 한 칸 쌓는다 */
  const openReviews = (target: ReviewsTarget) => {
    setReviewsTarget(target)
    layers.open("reviews")
  }
  /** 후기 화면을 닫는다. 그 위에 열려 있던 시트도 함께 닫힌다 */
  const closeReviews = () => {
    cancelOpening()
    layers.close("reviews")
    // 후기 탭에서 연 프로필은 후기 화면 없이 떠 있다
    layers.close("profile")
    setReviewsTarget(null)
    setProfileMember(null)
  }
  /** 후기 닉네임에서 그 사람의 프로필을 연다. 후기 화면 위에 브라우저 기록을 한 칸 쌓는다 */
  const openProfile = (memberId: number) => {
    setProfileMember(memberId)
    layers.open("profile")
  }
  const closeProfile = () => {
    cancelOpening()
    layers.close("profile")
    setProfileMember(null)
  }
  /**
   * 프로필의 후기에서 그 명소의 장소 화면으로 간다. 프로필과 후기 화면은 닫는다.
   * 오늘 추천 목록에 없는 명소는 이번 주 평가를 받아 지금 보는 밤으로 띄운다. 받는 동안은 두 화면을 그대로 두고
   * 그 후기 버튼에 여는 중이라고 보인다. 그 사이에 화면을 닫거나 밤을 바꾸면 늦게 온 응답은 버린다.
   */
  const openSpotOfReport = async (report: SpotReport) => {
    const spotId = report.spotId
    if (spotId == null || openingReport !== null) return
    const listed = places.find((place) => place.spotId === spotId)
    if (listed) {
      closeReviews()
      showDetail(placeKey(listed))
      setMapFocus({ lat: listed.latitude, lon: listed.longitude, at: Date.now() })
      return
    }
    const ticket = ++openingTicket.current
    const date = data?.date
    setOpeningReport(report.reportId)
    try {
      const outlook = await fetchSpotWeek(spotId, { minClearHours: query.minClearHours, preferBefore: query.preferBefore })
      if (ticket !== openingTicket.current || date !== listDate.current) return
      setOpeningReport(null)
      const place = outlook.places[0]
      if (!place) throw new Error("평가가 없는 명소")
      // 보는 밤의 평가가 없으면 다른 밤으로 넘기지 않는다. 목록과 지도가 부르는 밤과 어긋나기 때문이다
      const weekNight = date ? place.nights.find((item) => item.date === date) : place.nights[0]
      if (!weekNight) {
        if (date && closedOn(place, date)) {
          openClosure(closureOf(place, place.name ?? report.spotName ?? ""))
          return
        }
        throw new Error("그 밤의 평가가 없는 명소")
      }
      const shown = entryPlaceOf(place, weekNight, place.name ?? report.spotName ?? "")
      closeReviews()
      showDetail(placeKey(shown))
      setDetailSnapshot(shown)
      setMapFocus({ lat: shown.latitude, lon: shown.longitude, at: Date.now() })
    } catch {
      if (ticket !== openingTicket.current) return
      setOpeningReport(null)
      toast({ title: "이 장소를 열지 못했어요", description: report.spotName ?? undefined, variant: "destructive" })
    }
  }
  /** 시트를 바꿔 열거나(`null`이면) 닫는다. 브라우저 기록도 함께 맞춘다 */
  const showSheet = useCallback(
    (next: SheetKind | null) => {
      setSheet(next)
      if (next) layers.open("sheet")
      else layers.close("sheet")
    },
    [layers],
  )
  /** 지도를 화면 가득 펼쳤는지. 펼칠 때 브라우저 기록을 한 칸 쌓아서 뒤로 가기로 접을 수 있다 */
  const [mapFull, setMapFull] = useState(false)
  const closeMapFull = useCallback(() => {
    layers.close("mapfull")
    setMapFull(false)
  }, [layers])
  const toggleMapFull = () => {
    if (mapFull) {
      closeMapFull()
      return
    }
    setMapFull(true)
    layers.open("mapfull")
  }
  const coversMap = sheet !== null || reviewsTarget !== null || profileMember !== null
  useEffect(() => {
    if (!mapFull || coversMap) return
    const onKeyDown = (event: KeyboardEvent) => {
      // 검색창의 Esc는 검색창이 받는다
      if (event.key === "Escape" && !(event.target instanceof HTMLInputElement)) closeMapFull()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [mapFull, coversMap, closeMapFull])
  /** 길이 막힌 명소의 경고창을 띄운다 */
  const openClosure = useCallback(
    (target: ClosureTarget) => {
      setClosure(target)
      showSheet("closure")
    },
    [showSheet],
  )

  /**
   * 장소를 골라 카드에 띄운다. 화면에는 돌아가는 버튼이 없지만 처음 고를 때 브라우저 기록을 하나 쌓아서,
   * 휴대폰의 뒤로 가기가 사이트를 떠나지 않고 고르기 전으로 돌아오게 한다. 이어서 다른 곳을 고를 때는 더 쌓지 않는다.
   */
  const showDetail = (key: string) => {
    // 장소 화면은 화면 가득 펼친 지도 아래에 있다
    closeMapFull()
    // 주소로 들어와 띄운 장소는 기록을 쌓지 않았다. 거기서 다른 곳을 고르면 그때 처음 고른 것처럼 쌓는다
    if (!detailOpen.current || entryShown.current) {
      entryShown.current = false
      listScroll.current = scrollPosition()
      cameFrom.current = tab
      layers.open("detail")
    }
    // 후기 탭에서 고르면 장소 화면이 있는 목록으로 넘어간다. 뒤로 가면 후기 탭의 그 자리로 돌아온다
    if (tab === "feed") {
      setChosenTab("tonight")
      scrollPanelTo(0)
    }
    const found = findPlace(key)
    reportEvent("PLACE_OPEN")
    setDetailKey(key)
    setDetailSpotId(found?.spotId ?? null)
    // 북마크를 하거나 빼면 키가 바뀐다. 들고 있으면 그때 같은 자리로 다시 찾는다
    if (found) setDetailSnapshot(found)
  }
  /** 보고 있는 장소를 바뀐 모습으로 계속 띄운다. 이미 보던 곳이라 브라우저 기록은 쌓지 않는다 */
  const keepShowing = (place: NightPlace) => {
    setDetailKey(placeKey(place))
    setDetailSpotId(place.spotId ?? null)
    setDetailSnapshot(place)
  }
  /** 고른 장소를 풀고 가장 좋은 곳으로 돌아간다. `restore`면 고르기 전에 보던 탭과 자리로 돌아간다 */
  const leaveDetail = useCallback((restore: boolean) => {
    entryShown.current = false
    scrollToRestore.current = restore ? listScroll.current : null
    if (restore && cameFrom.current) setChosenTab(cameFrom.current)
    listScroll.current = null
    cameFrom.current = null
    setDetailKey(null)
    setDetailSpotId(null)
    setDetailSnapshot(null)
  }, [])
  /** 탭이나 날짜를 바꾸면서 고른 장소를 풀 때. 쌓아 둔 기록도 함께 되돌린다 */
  function closeDetail() {
    layers.close("detail")
    leaveDetail(false)
  }
  // 화면이 다시 그려진 직후, 눈에 보이기 전에 보던 자리로 옮긴다
  useLayoutEffect(() => {
    if (detailKey !== null || scrollToRestore.current === null) return
    const top = scrollToRestore.current
    scrollToRestore.current = null
    scrollPanelTo(top)
    // 스크롤할 곳은 화면 너비로만 정해지고, 돌아온 순간에만 옮기면 된다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailKey])

  // 주소로 들어왔으면 그 장소의 이번 주를 받아 처음 볼 밤을 정한다. 없는 명소이거나 받지 못하면 목록으로 시작한다
  useEffect(() => {
    if (!entry || entryStep?.status !== "fetching" || !ready) return
    const controller = new AbortController()
    const criteria = { minClearHours: query.minClearHours, preferBefore: query.preferBefore }
    const request =
      entry.kind === "spot"
        ? fetchSpotWeek(entry.spotId, criteria, controller.signal)
        : fetchWeek({ lat: entry.lat, lon: entry.lon }, criteria, controller.signal)
    request
      .then((outlook) => {
        const place = outlook.places[0]
        if (!place) {
          setEntryStep(null)
          return
        }
        const date = entryDateOf(entry.date, outlook, place)
        setKnownTonight(outlook.startDate)
        setSelectedDate(date === outlook.startDate ? null : date)
        setEntryStep({ status: "waiting", date, place })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        console.warn("[entry] 주소의 장소를 열지 못했습니다:", error)
        setEntryStep(null)
      })
    return () => controller.abort()
    // 들어올 때 한 번만 받는다. 기준은 그때의 설정을 쓴다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry, entryStep?.status, ready])
  // 좌표로 들어온 자리의 이름. 명소가 아니면 지역 이름으로 부른다
  const entryArea = useAreaName(entry?.kind === "at" ? { lat: entry.lat, lon: entry.lon } : null)
  // 그 밤의 추천이 오면 장소 화면을 띄운다. 들어온 화면이라 기록을 쌓지 않아서, 뒤로 가면 사이트를 나간다
  useEffect(() => {
    if (entryStep?.status !== "waiting" || !data || night.stale || data.date !== entryStep.date) return
    const { place: weekPlace, date } = entryStep
    setEntryStep(null)
    const listedPlace =
      weekPlace.spotId !== undefined
        ? data.places.find((place) => place.spotId === weekPlace.spotId)
        : data.places.find((place) => samePosition(place, weekPlace))
    const weekNight = weekPlace.nights.find((item) => item.date === date)
    const name = weekPlace.name ?? (entryArea ? `${entryArea} 근처` : ENTRY_UNNAMED)
    // 그 밤의 추천에 없는 명소(이동 시간 한도 밖)는 이번 주에 소개가 없으므로 서버가 받아 둔 소개를 붙인다
    const about = initial && initial.place.spotId !== undefined && initial.place.spotId === weekPlace.spotId ? initial.place : null
    const shown = listedPlace ?? (weekNight ? withAbout(entryPlaceOf(weekPlace, weekNight, name), about) : null)
    if (!shown) {
      // 겨울 통제로 그 밤의 평가가 없는 명소. 목록은 그 밤에 두고, 장소 화면 대신 왜 열리지 않았는지 알린다
      if (closedOn(weekPlace, date)) {
        openClosure(closureOf(weekPlace, name))
      }
      return
    }
    entryShown.current = true
    reportEvent("PLACE_OPEN")
    setDetailKey(placeKey(shown))
    setDetailSpotId(shown.spotId ?? null)
    setDetailSnapshot(shown)
    setMapFocus({ lat: shown.latitude, lon: shown.longitude, at: Date.now() })
    // 서버가 그려 둔 첫 장소 화면은 들어올 때의 값이라 바뀌지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryStep, data, night.stale, entryArea, openClosure])
  // 지역 이름이 장소 화면을 띄운 뒤에 오면 그때 이름을 붙인다
  useEffect(() => {
    if (!entryArea || detailSnapshot?.name !== ENTRY_UNNAMED) return
    setDetailSnapshot({ ...detailSnapshot, name: `${entryArea} 근처` })
  }, [entryArea, detailSnapshot])

  const selectDate = (date: string) => {
    if (date !== (selectedDate ?? tonightDate)) reportEvent("NIGHT_CHANGE")
    setSelectedDate(date === tonightDate ? null : date)
    // 목록의 밤을 고르면 장소 화면에서 고른 밤은 버린다. 같은 밤을 다시 눌러도 그 밤으로 맞춘다
    setPlaceNight(null)
    closeDetail()
    // 밤을 바꾸면 오른쪽이 그 밤의 1위로 돌아가므로, 지도 위에 띄운 다른 장소의 카드도 닫는다
    setPeekKey(null)
  }
  /** 장소 화면에 그 장소를 띄운다. 그 밤의 1위를 다시 누르면 고르기 전으로 돌아간다. 뒤로 가면 보던 자리로 돌아온다 */
  const selectPlace = (key: string) => {
    if (key === topKey && tab !== "feed") closeDetail()
    else showDetail(key)
    scrollPanelTo(0, true)
  }
  const openPlace = (place: NightPlace) => {
    closeMapFull()
    setDetailSnapshot(place)
    selectPlace(placeKey(place))
    setPeekKey(null)
    // 좁은 화면의 지도에서 열면 장소 화면이 있는 목록으로 넘어간다. 뒤로 가면 지도로 돌아온다
    if (tab === "map") setChosenTab("tonight")
    // 다른 지역을 보고 있었어도 지도가 그 장소로 옮겨 간다
    setMapFocus({ lat: place.latitude, lon: place.longitude, at: Date.now() })
  }
  /**
   * PC의 지도에서 표식을 누르면 오른쪽의 카드에 그 장소를 띄우고, 지도 위에는 그 자리의 하늘 밝기를 띄운다.
   * 띄워 둔 표식을 다시 누르면 고르기를 풀고 그 밤의 1위로 돌아간다
   */
  const openFromMap = (key: string) => {
    if (!pick && (key === peekKey || key === detailKey)) {
      closeDetail()
      setPeekKey(null)
      return
    }
    selectPlace(key)
    setPeekKey(key)
    setPick(null)
  }
  /** 좁은 화면의 지도에서 표식을 누르면 미리보기를 띄운다. 같은 표식을 다시 누르면 닫는다 */
  const peekOnMap = (key: string) => {
    setPeekKey(key === peekKey && !pick ? null : key)
    setPick(null)
  }
  const clearPick = () => setPick(null)
  const pickOnMap = (place: PickedPlace) => {
    if (finder) {
      // 찾기 모드에서는 지도의 빈 곳을 눌러도 자리를 바꾸지 않는다. 검색으로 다른 곳을 고르면 모드를 나간다
      if (place.source === "map") return
      layers.close("finder")
      setFinder(null)
    }
    setPick(place)
    setPeekKey(null)
    setReportMark(null)
  }
  /** 더 어두운 곳 찾기 모드를 켠다. 브라우저 기록을 한 칸 쌓아서 뒤로 가기로 나갈 수 있다 */
  const startFinder = (next: Finder) => {
    setFinder(next)
    setPick(null)
    setPeekKey(null)
    setReportMark(null)
    layers.open("finder")
  }
  const findDarkerFromPick = () => {
    if (pick) startFinder({ origin: { lat: pick.lat, lon: pick.lon }, name: pickName, from: { kind: "pick", pick } })
  }
  const findDarkerFromSpot = (place: NightPlace) =>
    startFinder({ origin: { lat: place.latitude, lon: place.longitude }, name: place.name, from: { kind: "spot", key: placeKey(place) } })
  /** 모드를 나가며 켜기 전에 보던 명소나 자리를 다시 띄운다 */
  const endFinder = () => {
    if (!finder) return
    setFinder(null)
    if (finder.from.kind === "pick") {
      setPick(finder.from.pick)
      setPeekKey(null)
    } else {
      setPick(null)
      setPeekKey(finder.from.key)
    }
  }
  const leaveFinder = () => {
    layers.close("finder")
    endFinder()
  }
  /** 범위를 바꾼다. 찾은 곳이 바뀌므로 고른 줄을 접는다 */
  const changeDarkerRadius = (radiusKm: number) => {
    setDarkerRadius(radiusKm)
    setPick(null)
  }
  /** 찾은 곳을 고른다. 고른 곳은 지도에서 고른 자리와 같이 다뤄서, 이번 주 보기와 북마크가 그 자리로 열린다 */
  const selectDarker = (index: number) => {
    const place = darker?.status === "ready" ? darker.places[index] : null
    if (place) setPick({ source: "map", lat: place.lat, lon: place.lon })
  }
  /** 고른 위치를 출발 위치로 삼는다. 이동 시간을 여기서부터 다시 잰다 */
  const startFromPick = () => {
    if (!pick) return
    const name = (pick.name ?? pickArea ?? "고른 위치").slice(0, ORIGIN_NAME_MAX)
    settingsState.update({
      origin: { kind: "place", name, lat: roundPosition(pick.lat), lon: roundPosition(pick.lon) },
    })
    toast({ title: "출발 위치를 바꿨어요", description: `${name}에서 걸리는 시간으로 다시 추천해요.` })
    setPick(null)
  }

  /**
   * 추천 명소를 내 장소로 저장하거나, 저장해 둔 곳을 뺀다. 저장하면 다음 추천부터 내 장소로 나오고
   * 내 장소 탭에서 이번 주를 한꺼번에 볼 수 있다.
   */
  const toggleSaved = async (place: NightPlace): Promise<boolean> => {
    if (!isAuthenticated) {
      if (place.spotId !== undefined) askLogin({ kind: "saveSpot", spotId: place.spotId, name: place.name })
      return false
    }
    setSavingKey(placeKey(place))
    try {
      if (place.type === "BOOKMARK") {
        await bookmarksApi.deleteBookmark(place.id)
        toast({ title: "북마크에서 뺐어요", description: place.name })
        // 잘못 눌렀을 수도 있으니 다른 곳으로 넘어가지 않고 이 장소를 계속 보여 준다. 버튼만 풀려서 바로 다시 누를 수 있다
        const kept = unsavedPlace(place)
        keepShowing(kept)
        rememberReleased(kept)
      } else if (isUnsavedCustom(place)) {
        await bookmarksApi.addBookmark({
          type: "CUSTOM",
          name: place.name,
          address: place.address || `${place.latitude.toFixed(4)}, ${place.longitude.toFixed(4)}`,
          latitude: place.latitude,
          longitude: place.longitude,
        })
        toast({ title: "북마크했어요", description: place.name })
      } else {
        await bookmarksApi.addBookmark({ type: "SPOT", spotId: place.spotId, name: place.name })
        toast({ title: "북마크했어요", description: place.name })
      }
      reloadNights()
      return true
    } catch (error) {
      if (isConflict(error)) {
        // 다른 기기에서 저장했거나 두 번 눌렀다. 이미 저장된 것이니 오류로 띄우지 않고 목록을 다시 받는다
        toast({ title: "이미 북마크한 곳이에요", description: place.name })
        reloadNights()
        return true
      }
      setSavingKey(null)
      toast({ title: "북마크하지 못했어요", description: "잠시 뒤에 다시 시도해 주세요.", variant: "destructive" })
      return false
    }
  }
  /**
   * 장소 카드의 종. 북마크한 곳이면 그곳의 알림만 켜고 끄고, 북마크하지 않은 곳이면 북마크한다(북마크하면 알림이 켜진 채로
   * 시작한다). 계정 알림이 꺼져 있으면 이어서 켠다. 켜지 못하면 그 사정을 보여 주는 설정 시트를 연다.
   */
  const pressBell = async (place: NightPlace) => {
    const accountOn = alerts.phase === "on"
    const turnAccountOn = async () => {
      const on = await alerts.enable()
      if (!on) showSheet("settings")
      return on
    }
    setBellKey(placeKey(place))
    try {
      if (place.type !== "BOOKMARK") {
        if ((await toggleSaved(place)) && !accountOn) await turnAccountOn()
        return
      }
      const placeOn = placeAlerts.alerts.find((alert) => alert.id === place.id)?.enabled ?? true
      if (!accountOn) {
        if (!placeOn) await placeAlerts.change(place.id, true)
        if (await turnAccountOn()) toast({ title: "좋은 밤에 알려 드릴게요", description: place.name })
        return
      }
      await placeAlerts.change(place.id, !placeOn)
      toast({ title: placeOn ? "이곳은 알리지 않을게요" : "좋은 밤에 알려 드릴게요", description: place.name })
    } catch {
      toast({ title: "알림을 바꾸지 못했어요", description: "잠시 뒤에 다시 시도해 주세요.", variant: "destructive" })
    } finally {
      setBellKey(null)
    }
  }
  /** 북마크를 뺀 곳을 지도에 남기고, 다른 밤에도 그릴 수 있게 그곳의 이번 주를 받아 둔다 */
  const rememberReleased = (place: NightPlace) => {
    if (!data) return
    const date = data.date
    setReleased((current) => [...current.filter((item) => !samePosition(item.place, place)), { place, date, week: null }])
    fetchWeek({ lat: place.latitude, lon: place.longitude }, query)
      .then((outlook) => {
        const week = outlook.places[0] ?? null
        setReleased((current) => current.map((item) => (samePosition(item.place, place) ? { ...item, week } : item)))
      })
      .catch(() => {
        // 이번 주를 받지 못하면 뺀 밤에만 표식이 남는다
      })
  }
  /**
   * 다음 좋은 밤 줄의 알림 받기. 홈 화면에 추가해야 알림을 받는 기기(아이폰 사파리 탭)나 알림을 받을 수 없는 브라우저면
   * 로그인부터 시키지 않고 그 사정을 줄 아래에 적는다. 홈 화면 앱은 사파리와 저장소가 따로라 거기서 다시 로그인해야 한다.
   * 로그인하지 않았으면 로그인 창을 열고, 로그인하면 이어서 한다.
   */
  const pressNextAlert = (target: AlertTarget | null) => {
    const environment = pushEnvironment()
    if (environment !== "ready") {
      setNextAlertNotice(environment)
      return
    }
    setNextAlertNotice(null)
    if (!authStore.getState().isAuthenticated) {
      askLogin({ kind: "nextNightAlert", place: target })
      return
    }
    void alertForNextNight(target, false)
  }
  /**
   * 그 곳을 북마크하지 않았으면 북마크하고(북마크하면 그곳 알림은 켜진 채로 시작한다) 계정 알림을 켠다. 로그인 창을 거쳐
   * 왔고 알림 권한을 아직 묻지 않았으면, 누르지 않은 채로 권한을 물으면 브라우저가 막으므로 알림 설정을 열어 켜기를 누르게 한다.
   * 켜지 못하면 그 사정을 보여 주는 설정 시트를 연다(종 버튼과 같다).
   */
  const alertForNextNight = async (target: AlertTarget | null, fromLogin: boolean) => {
    setNextAlertBusy(true)
    try {
      if (target && !target.saved) {
        try {
          await bookmarksApi.addBookmark(
            target.spotId !== undefined
              ? { type: "SPOT", spotId: target.spotId, name: target.name }
              : {
                  type: "CUSTOM",
                  name: target.name,
                  address: target.address || `${target.latitude.toFixed(4)}, ${target.longitude.toFixed(4)}`,
                  latitude: roundPosition(target.latitude),
                  longitude: roundPosition(target.longitude),
                },
          )
        } catch (error) {
          if (!isConflict(error)) {
            toast({ title: "북마크하지 못했어요", description: "잠시 뒤에 다시 시도해 주세요.", variant: "destructive" })
            return
          }
        }
        reloadNights()
      }
      if (alerts.phase !== "on") {
        const asked = typeof Notification !== "undefined" && Notification.permission !== "default"
        if (fromLogin && !asked) {
          showSheet("settings")
          return
        }
        if (!(await alerts.enable())) {
          showSheet("settings")
          return
        }
      }
      if (target) setNextAlertedAt(`${target.latitude},${target.longitude}`)
      toast({ title: "좋은 밤에 알려 드릴게요", description: target?.name })
    } finally {
      setNextAlertBusy(false)
    }
  }
  /** 다른 페이지로 옮기지 않고 로그인 창을 띄운다. 로그인하면 `after`를 이어서 한다 */
  const askLogin = (after: AfterLogin) => {
    setAfterLogin(after)
    showSheet("login")
  }
  /** 계획 시트를 연다. 밤 이름은 연 때의 오늘 밤에 견준다 */
  const openPlanSheet = (place: NightPlace, date: string, evaluated: boolean) => {
    setPlanTarget({ place, date, evaluated, nightLabel: tonightDate ? nightName(date, tonightDate) : "그날 밤" })
    showSheet("plan")
  }
  /**
   * 장소 화면의 "이날 밤에 가기". 그 밤에 세운 계획이 있으면 계획 화면으로 가고, 로그인하지 않았으면 로그인 창을 먼저 띄운다.
   * 소셜 로그인으로 떠났다 돌아와도 같은 장소와 밤으로 돌아와 시트를 열도록 장소의 모습을 통째로 남긴다
   */
  const pressPlan = (place: NightPlace, date: string, evaluated: boolean) => {
    const existing = planList ? planFor(planList.plans, place, date) : null
    if (existing) {
      router.push(`/plans/${existing.id}`)
      return
    }
    if (!authStore.getState().isAuthenticated) {
      askLogin({ kind: "plan", place, date, evaluated })
      return
    }
    openPlanSheet(place, date, evaluated)
  }
  /** 로그인하고 돌아와 계획 시트를 열기 전에, 떠날 때 보던 장소와 밤을 장소 화면에 되살린다 */
  const restorePlanPlace = (after: { place: NightPlace; date: string }) => {
    // 떠날 때 남긴 것은 장소의 키뿐이라, 추천에 없는 자리(지도에서 고른 곳)는 들고 간 모습으로 띄운다
    if (detailKey !== null && detailKey === placeKey(after.place) && !detailSnapshot) setDetailSnapshot(after.place)
    setPendingPlanNight(after)
  }
  /** 로그인한 뒤에 미뤄 둔 일을 한다. 내 장소가 추천에 들어오도록 추천은 늘 다시 받는다 */
  const continueAfterLogin = async (after: AfterLogin | null) => {
    if (after?.kind === "saveSpot") {
      try {
        await bookmarksApi.addBookmark({ type: "SPOT", spotId: after.spotId, name: after.name })
        toast({ title: "북마크했어요", description: after.name })
      } catch (error) {
        toast(
          isConflict(error)
            ? { title: "이미 북마크한 곳이에요", description: after.name }
            : { title: "북마크하지 못했어요", description: "잠시 뒤에 다시 시도해 주세요.", variant: "destructive" },
        )
      }
    }
    reloadNights()
    if (after?.kind === "savePick") showSheet("save")
    // 알림을 켜려다 로그인했으면 설정으로 돌려보낸다. 권한 창은 켜기를 다시 눌렀을 때 띄워야 브라우저가 막지 않는다
    if (after?.kind === "alerts") showSheet("settings")
    if (after?.kind === "report") openReport(after)
    if (after?.kind === "pointReport") openPointReport(after)
    if (after?.kind === "nextNightAlert") void alertForNextNight(after.place, true)
    if (after?.kind === "plan") {
      setPlanRevision((value) => value + 1)
      restorePlanPlace(after)
      openPlanSheet(after.place, after.date, after.evaluated)
    }
  }
  /**
   * 다녀온 밤의 후기 시트. 로그인하지 않았으면 로그인 창을 먼저 띄우고, 로그인하면 이어서 연다.
   * 후기 화면에서 내 후기를 고칠 때는 `initialNight`로 그 밤을 골라 둔다
   */
  const openReport = (spot: { spotId: number; name: string; initialNight?: string }) => {
    if (!authStore.getState().isAuthenticated) {
      askLogin({ kind: "report", spotId: spot.spotId, name: spot.name })
      return
    }
    setReportTarget({ kind: "spot", spotId: spot.spotId, name: spot.name, initialNight: spot.initialNight })
    showSheet("report")
  }
  /** 지도에서 고른 자리의 후기 시트. 내 좌표 후기를 고칠 때는 `editing`으로 연다 */
  const openPointReport = (point: { lat: number; lon: number; name: string; editing?: PlacedReport }) => {
    if (!authStore.getState().isAuthenticated) {
      askLogin({ kind: "pointReport", lat: point.lat, lon: point.lon, name: point.name })
      return
    }
    // 로그인 뒤에 이어서 열 때는 미뤄 둔 일(`kind: "pointReport"`)이 그대로 넘어오므로, 펼치지 않고 필요한 것만 옮긴다
    setReportTarget({ kind: "point", lat: point.lat, lon: point.lon, name: point.name, editing: point.editing })
    showSheet("report")
  }
  /** 근처나 전국 목록의 내 후기를 고친다. 명소 후기는 그 명소의 시트로, 좌표 후기는 좌표 후기 시트로 연다 */
  const editPlaced = (report: PlacedReport) => {
    if (report.spotId !== null) {
      openReport({ spotId: report.spotId, name: report.spotTitle ?? "명소", initialNight: report.nightDate })
      return
    }
    if (report.latitude === null || report.longitude === null) return
    openPointReport({ lat: report.latitude, lon: report.longitude, name: report.areaName ?? "고른 위치", editing: report })
  }
  /**
   * 명소의 후기 목록에 든 명소 바로 옆의 내 좌표 후기를 고친다. 목록의 항목에는 위치가 없어 후기를 통째로 받은 뒤
   * 좌표 후기 시트로 연다. 명소 후기 주소로 고치면 새 명소 후기가 생기므로 쓰지 않는다
   */
  const editAdjacent = (report: SpotReport) => {
    void reportsApi
      .get(report.reportId)
      .then(editPlaced)
      .catch(() => toast({ title: "후기를 불러오지 못했어요", description: "잠시 뒤에 다시 시도해 주세요.", variant: "destructive" }))
  }
  /**
   * 후기의 위치 보기. 후기 화면을 닫고 지도를 그 자리로 옮겨 표식을 찍는다. 좁은 화면에서는 지도 탭으로 간다.
   * 위치 보기는 정확한 자리를 보려는 것이라 군 하나보다 더 당긴다
   */
  const showReportOnMap = (report: { latitude: number; longitude: number }) => {
    closeReviews()
    const position = { lat: report.latitude, lon: report.longitude }
    setReportMark(position)
    setReportFocus({ ...position, at: Date.now(), zoom: 11 })
    setPick(null)
    setPeekKey(null)
    if (!isDesktop && tab !== "map") {
      selectTab("map")
      // 후기 화면을 닫으며 되돌린 기록 칸이 그 칸을 쌓을 때의 스크롤(장소 화면 아래쪽)을 되살린다. 지도가 보이도록 그 뒤에 맨 위로 간다
      window.addEventListener("popstate", () => requestAnimationFrame(() => window.scrollTo({ top: 0 })), { once: true })
    }
  }
  const finishLogin = () => {
    const after = afterLogin
    setAfterLogin(null)
    showSheet(null)
    toast({ title: "로그인했어요" })
    void continueAfterLogin(after)
  }
  // 소셜 로그인에서 돌아왔으면, 로그인 확인이 끝난 뒤에 미뤄 둔 일을 한다
  useEffect(() => {
    if (!resumed || isInitializing) return
    setResumed(null)
    if (!isAuthenticated) return
    // 첫 닉네임 시트와 겹치지 않게, 시트를 여는 일(고른 위치 저장, 후기)은 닉네임을 정한 뒤로 미룬다.
    // 후기 시트는 닉네임과 함께 보이므로 닉네임을 먼저 정해야 하기도 하다
    if (welcome && (resumed.kind === "savePick" || resumed.kind === "report" || resumed.kind === "pointReport" || resumed.kind === "plan")) {
      afterWelcome.current = resumed
      void continueAfterLogin({ kind: "none" })
      // 계획 시트는 닉네임 뒤에 열지만, 장소 화면의 밤은 지금 되돌려 둔다
      if (resumed.kind === "plan") restorePlanPlace(resumed)
    } else {
      void continueAfterLogin(resumed)
    }
    // 돌아온 뒤 한 번만 하면 된다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumed, isInitializing, isAuthenticated])
  // 소셜로 방금 가입했으면 로그인 확인이 끝난 뒤에 닉네임을 정하게 한다
  useEffect(() => {
    if (!welcome || isInitializing) return
    setWelcome(false)
    if (!isAuthenticated) return
    setNicknameWelcome(true)
    showSheet("nickname")
    // 돌아온 뒤 한 번만 하면 된다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [welcome, isInitializing, isAuthenticated])
  const closeNickname = () => {
    setNicknameWelcome(false)
    const after = afterWelcome.current
    afterWelcome.current = null
    if (after?.kind === "report") {
      openReport(after)
      return
    }
    if (after?.kind === "pointReport") {
      openPointReport(after)
      return
    }
    if (after?.kind === "plan") {
      setPlanRevision((value) => value + 1)
      openPlanSheet(after.place, after.date, after.evaluated)
      return
    }
    showSheet(after?.kind === "savePick" ? "save" : null)
  }
  /** 소셜 로그인으로 떠나기 직전에 보던 것과 하려던 일을 남긴다 */
  const rememberBeforeLeaving = () => {
    const resume: Resume = { tab, date: selectedDate, detailKey, detailSpotId, pick, after: afterLogin }
    try {
      window.sessionStorage.setItem(RESUME_KEY, JSON.stringify(resume))
    } catch {
      // 저장소를 쓸 수 없으면 돌아와서 처음 화면부터 본다
    }
  }

  /** 다른 화면에서 고른 밤의 추천 순위로 간다 */
  const openNight = (date: string) => {
    showSheet(null)
    setChosenTab("tonight")
    selectDate(date)
    scrollPanelTo(0)
  }
  const savePicked = async (name: string): Promise<boolean> => {
    if (!pick) return false
    try {
      await bookmarksApi.addBookmark({
        type: "CUSTOM",
        name,
        // 직접 고른 위치는 주소가 있어야 저장된다. 지역 이름을 모르면 좌표를 적는다
        address: pick.address || pickArea || `${pick.lat.toFixed(4)}, ${pick.lon.toFixed(4)}`,
        latitude: roundPosition(pick.lat),
        longitude: roundPosition(pick.lon),
      })
      toast({ title: "북마크했어요", description: name })
      setPick(null)
      reloadNights()
      return true
    } catch (error) {
      if (isConflict(error)) {
        toast({ title: "이미 북마크한 곳이에요", description: name })
        setPick(null)
        reloadNights()
        return true
      }
      toast({ title: "북마크하지 못했어요", description: "잠시 뒤에 다시 시도해 주세요.", variant: "destructive" })
      return false
    }
  }
  const selectTab = (next: Tab) => {
    // 후기 탭을 보면서 다시 누르면 맨 위로 가서 새로 받는다
    if (next === "feed" && tab === "feed") {
      setFeedRefresh((value) => value + 1)
      scrollPanelTo(0, true)
      return
    }
    setChosenTab(next)
    closeDetail()
    if (next === "feed") {
      setFeedSeen(true)
      // 후기 탭에서 연 장소 화면에서 다시 누르면 이미 쌓아 둔 칸으로 돌아간다
      if (!feedOpen.current) {
        feedFrom.current = tab
        feedOpen.current = true
        layers.open("feed")
      }
    } else if (feedOpen.current) {
      feedOpen.current = false
      layers.close("feed")
    }
    // 위치 보기로 옮겨 갈 곳은 한 번만 쓴다. 남겨 두면 지도 탭을 다시 열 때마다 그리로 날아간다
    if (next !== "map") setReportFocus(null)
    // 이전 탭에서 내려 둔 스크롤이 남으면 새 화면의 중간부터 보인다
    scrollPanelTo(0)
  }
  /**
   * 머리의 로고. 열린 층(장소 화면, 후기 화면, 프로필, 시트, 패널)을 모두 닫고 목록의 맨 위로 간다. 좁은 화면의 지도 탭이면
   * 추천 탭으로 간다. 쌓아 둔 기록 칸은 되돌려서, 그 뒤의 뒤로 가기가 닫은 층을 다시 열지 않고 사이트에 들어오기 전으로 간다.
   * 보던 밤은 그대로 둔다
   */
  const goHome = () => {
    cancelOpening()
    const steps = layers.closeAll()
    // 주소로 들어와 띄운 장소는 기록 칸이 없어 위에서 닫히지 않는다
    leaveDetail(false)
    setMediaView(null)
    setPick(null)
    setPeekKey(null)
    setChosenTab("tonight")
    setReportFocus(null)
    // 넓은 화면은 카드와 후보 목록이 따로 스크롤된다. 둘 다 맨 위로 올린다
    const toTop = () => {
      scrollPanelTo(0)
      for (const node of document.querySelectorAll<HTMLElement>(".bb .panel, .bb .panel > .view")) node.scrollTop = 0
    }
    toTop()
    // 기록 칸을 되돌리면 브라우저가 그 칸의 스크롤을 되살린다. 그 뒤에 다시 맨 위로 간다
    if (steps > 0) window.addEventListener("popstate", () => requestAnimationFrame(toTop), { once: true })
    else requestAnimationFrame(toTop)
  }
  const openSettings = useCallback(() => showSheet("settings"), [showSheet])
  const openOrigin = useCallback(() => showSheet("origin"), [showSheet])
  const openSources = useCallback(() => showSheet("sources"), [showSheet])
  const openGuide = useCallback(() => showSheet("guide"), [showSheet])
  const openFirstGuide = useCallback(() => showSheet("firstGuide"), [showSheet])
  // 달빛 달력을 열 때 먼저 고를 밤. 목록 화면의 현상 안내에서 예보가 닿지 않는 밤을 누르면 그 날짜로 연다
  const [moonDate, setMoonDate] = useState<string | null>(null)
  const openMoon = useCallback(() => {
    setMoonDate(null)
    showSheet("moon")
  }, [showSheet])
  const openMoonAt = useCallback(
    (date: string) => {
      setMoonDate(date)
      showSheet("moon")
    },
    [showSheet],
  )
  /** 추천 시간 도움말. 보고 있는 그 밤의 장소를 들고 연다 */
  const [whyPlace, setWhyPlace] = useState<NightPlace | null>(null)
  const openWhy = useCallback(
    (place: NightPlace) => {
      setWhyPlace(place)
      showSheet("why")
    },
    [showSheet],
  )
  const closeSheet = useCallback(() => showSheet(null), [showSheet])

  /** 장소 카드에 붙이는 저장 버튼 */
  const heroExtras = (place: NightPlace): CardExtras => {
    // 주소로 연 자리처럼 저장하지 않은 곳으로 떠 있어도, 50m 안에 북마크가 있으면 그것을 연다
    const existing = isUnsavedCustom(place) ? savedNear({ lat: place.latitude, lon: place.longitude }) : null
    const saved = place.type === "BOOKMARK" || existing !== null
    const busy = savingKey === placeKey(place)
    // 북마크를 뺀 직접 고른 위치도 버튼을 남겨, 잘못 뺐으면 그 자리에서 다시 북마크한다
    const canSave = saved || place.spotId !== undefined || isUnsavedCustom(place)
    const ringing = place.type === "BOOKMARK" && bellOn(alerts.phase === "on", placeAlerts.alerts, place.id)
    // 종은 로그인했을 때만 둔다. 50m 안의 다른 북마크로 열리는 자리에는 그 북마크를 열어 거기서 바꾼다
    const bell =
      isAuthenticated && canSave && !existing ? (
        <button
          type="button"
          className="bell-pill"
          aria-pressed={ringing}
          aria-label={ringing ? "좋은 밤 알림 켜짐. 누르면 이곳 알림을 꺼요" : "좋은 밤 알림"}
          title={ringing ? "좋은 밤 알림 켜짐" : "좋은 밤 알림"}
          disabled={busy || bellKey === placeKey(place) || alerts.busy}
          onClick={() => void pressBell(place)}
        >
          <BellIcon filled={ringing} />
        </button>
      ) : null
    return {
      // 저장 버튼은 하나만 둔다. 사진 바로 아래라 스크롤하지 않고 누를 수 있고 사진을 가리지 않는다
      save: canSave ? (
        <div className="card-actions">
        {bell}
        <button
          type="button"
          className="save-pill"
          aria-pressed={saved}
          aria-label={existing ? "북마크됨. 누르면 북마크한 곳을 열어요" : saved ? "북마크됨. 누르면 빼요" : "북마크"}
          aria-busy={busy}
          title={saved ? "북마크됨" : "북마크"}
          disabled={busy}
          onClick={() => (existing && data ? openPlace(nightPlaceOf(existing, data)) : void toggleSaved(place))}
        >
          <BookmarkIcon filled={saved} />
        </button>
        </div>
      ) : null,
    }
  }

  /** 후기 화면이나 후기 탭에서 내 후기를 지웠을 때 */
  const onReportRemoved = (ok: boolean) => {
    if (!ok) {
      toast({ title: "후기를 지우지 못했어요", description: "잠시 뒤에 다시 시도해 주세요.", variant: "destructive" })
      return
    }
    setReportRevision((value) => value + 1)
    toast({ title: "후기를 지웠어요" })
  }
  const pickReviews = useNearbyCount(pick, reportRevision)
  const pickSaved = pick ? savedNear(pick) : null
  /** 표식을 눌렀을 때의 미리보기. 좁은 화면의 지도와 화면 가득 펼친 지도에 띄운다 */
  const peekCard = peekPlace ? (
    <div className="peek">
      <div className="nm">
        {peekPlace.name} <Rating level={peekPlace.level} compact />
      </div>
      <div className="sb">
        {joinParts([
          peekPlace.viewpoint,
          peekPlace.bestWindow ? windowText(peekPlace.bestWindow) : patternText(peekPlace.pattern),
          travelText(peekPlace.travel),
        ])}
      </div>
      <button type="button" className="btn primary" onClick={() => openPlace(peekPlace)}>
        자세히
      </button>
      <PickSky state={peekSky} />
      <button type="button" className="act-row pick-darker" onClick={() => findDarkerFromSpot(peekPlace)}>
        <FlaskIcon />
        <span>더 어두운 곳 찾기</span>
        <ChevronIcon />
      </button>
    </div>
  ) : null
  const pickCard = pick ? (
    <div className="peek pickcard">
      <div className="nm">{pickName}</div>
      <div className="sb">
        {joinParts([pick.address, `${pick.lat.toFixed(3)}, ${pick.lon.toFixed(3)}`])}
      </div>
      <PickSky state={pickSky} showLights />
      {pickAbroad ? <div className="pick-sky muted">한국 밖은 하늘 밝기만 볼 수 있어요</div> : null}
      <div className="pick-actions" hidden={pickAbroad}>
        <button type="button" className="btn" onClick={startFromPick}>
          여기서 출발
        </button>
        {isAuthenticated && pickSaved && data ? (
          // 이미 북마크한 곳이면 다시 저장하지 않고 그 북마크를 연다
          <button
            type="button"
            className="btn primary"
            aria-pressed="true"
            onClick={() => {
              setPick(null)
              openPlace(nightPlaceOf(pickSaved, data))
            }}
          >
            <BookmarkIcon filled />
            북마크됨
          </button>
        ) : isAuthenticated ? (
          <button type="button" className="btn primary" onClick={() => showSheet("save")}>
            북마크
          </button>
        ) : (
          <button type="button" className="btn primary" onClick={() => askLogin({ kind: "savePick" })}>
            로그인하고 북마크
          </button>
        )}
        <button type="button" className="btn wide" onClick={() => showSheet("week")}>
          <CalendarIcon />
          앞으로 7일 보기
        </button>
        <button type="button" className="act-row pick-darker" onClick={findDarkerFromPick}>
          <FlaskIcon />
          <span>더 어두운 곳 찾기</span>
          <ChevronIcon />
        </button>
        <button
          type="button"
          className="act-row pick-reviews"
          onClick={() => openReviews({ lat: pick.lat, lon: pick.lon, name: pickName })}
        >
          <CameraIcon />
          <span>
            {pickReviews === null
              ? "근처 후기"
              : pickReviews.count === 0
                ? "이 근처 첫 후기 남기기"
                : `근처 후기 ${pickReviews.count}${pickReviews.more ? "개 넘게" : "개"}`}
          </span>
          <ChevronIcon />
        </button>
      </div>
      <div className="pick-links" hidden={pickAbroad}>
        <a href={roadviewUrl(pick)} target="_blank" rel="noopener noreferrer">
          로드뷰
          <ExternalIcon />
        </a>
        <a href={routeUrl(pickName, pick)} target="_blank" rel="noopener noreferrer">
          길찾기
          <ExternalIcon />
        </a>
      </div>
      <button type="button" className="x-btn" aria-label="고른 위치 지우기" onClick={() => setPick(null)}>
        <CloseIcon />
      </button>
    </div>
  ) : null
  /** 찾기 모드에서 지도에 그릴 것. 찾는 중이거나 찾지 못했으면 기준 자리만 그린다 */
  const darkerPlaces = darker?.status === "ready" ? darker.places : []
  const darkerSelected = pick ? darkerPlaces.findIndex((place) => place.lat === pick.lat && place.lon === pick.lon) : -1
  const finderMap = finder ? { origin: finder.origin, places: darkerPlaces, selected: darkerSelected >= 0 ? darkerSelected : null } : null
  const finderCard =
    finder && darker ? (
      <DarkerPanel
        state={darker}
        originName={finder.name}
        radiusKm={darkerRadius}
        onRadius={changeDarkerRadius}
        selected={finderMap?.selected ?? null}
        onSelect={selectDarker}
        onRetry={() => setDarkerRetry((value) => value + 1)}
        onClose={leaveFinder}
        actions={
          <>
            <button type="button" className="darker-act" onClick={() => showSheet("week")}>
              앞으로 7일 보기
            </button>
            {isAuthenticated && pickSaved ? (
              <span className="darker-saved">
                <BookmarkIcon filled />
                북마크됨
              </span>
            ) : isAuthenticated ? (
              <button type="button" className="darker-act" onClick={() => showSheet("save")}>
                북마크
              </button>
            ) : (
              <button type="button" className="darker-act" onClick={() => askLogin({ kind: "savePick" })}>
                로그인하고 북마크
              </button>
            )}
          </>
        }
      />
    ) : null

  // 가볼 만한 곳이 없는 밤의 "다음 좋은 밤" 줄. 밤 요약을 받는 동안은 undefined라 찾는 중이라고 적고, 받지 못했으면 두지 않는다.
  // 알림을 켤 때 북마크할 곳은 다음 좋은 밤의 가장 좋은 곳이고, 그 밤을 아직 받지 못했거나 좋은 밤이 없으면 이 밤의 첫 후보다
  const alertPlace = nextTop ?? data?.places[0] ?? null
  const alertTarget: AlertTarget | null = alertPlace
    ? {
        name: alertPlace.name,
        spotId: alertPlace.spotId,
        latitude: alertPlace.latitude,
        longitude: alertPlace.longitude,
        address: alertPlace.address,
        saved: alertPlace.type === "BOOKMARK",
      }
    : null
  const nextLine =
    nightSummary.loading && nightSummary.summary === null ? undefined : nextNight && tonightDate ? (
      <NextNightLine
        next={nextNight}
        tonightDate={tonightDate}
        place={nextTop}
        onOpen={(date) => {
          reportEvent("NEXT_NIGHT")
          selectDate(date)
          scrollPanelTo(0)
        }}
        alert={{
          hidden:
            isAuthenticated &&
            alerts.phase === "on" &&
            (alertTarget === null || alertTarget.saved || nextAlertedAt === `${alertTarget.latitude},${alertTarget.longitude}`),
          busy: nextAlertBusy || alerts.busy,
          onPress: () => pressNextAlert(alertTarget),
          notice: nextAlertNotice,
        }}
      />
    ) : null
  /** 장소 화면에 띄우는 곳. 고른 곳이 없으면 그 밤의 1위다 */
  const shownPlace = detailPlace ?? topPlace
  // 장소 화면에서 고른 밤은 그 장소와 후보 목록의 밤에 매인다. 둘 중 하나라도 바뀌면 고른 밤을 버리고 목록의 밤으로 돌아간다.
  // 버리지 않으면, 목록의 밤을 바꿨다 되돌렸을 때 예전에 고른 밤이 지도에만 되살아난다
  const placeViewKey = shownPlace && data ? `${shownPlace.latitude},${shownPlace.longitude}/${data.date}` : null
  if (placeNight && placeNight.key !== placeViewKey) setPlaceNight(null)
  if (pendingPlanNight && placeViewKey && data && shownPlace && samePosition(shownPlace, pendingPlanNight.place)) {
    setPendingPlanNight(null)
    if (pendingPlanNight.date !== data.date) setPlaceNight({ key: placeViewKey, date: pendingPlanNight.date })
  }
  /** 장소 화면과 지도가 보여 주는 밤. 장소 화면의 날짜 칸에서 고른 밤이고, 고르지 않았으면 후보 목록의 밤이다 */
  const viewNightDate = placeNight && placeNight.key === placeViewKey ? placeNight.date : (data?.date ?? null)
  const viewNightName = viewNightDate && tonightDate ? nightName(viewNightDate, tonightDate) : shownNightName
  // 주소창은 장소 화면이 보여 주는 장소와 밤을 따라간다. 고른 장소가 없는 오늘 밤(첫 화면)은 `/`다.
  // 기록을 쌓지 않고 지금 칸의 주소만 바꿔서, 시트와 장소 화면을 층으로 닫는 뒤로 가기는 그대로다
  const addressPath =
    entryStep || !data || !tonightDate
      ? null
      : tab === "tonight" && shownPlace && viewNightDate && (detailPlace || viewNightDate !== tonightDate)
        ? sharePath(shownPlace, viewNightDate)
        : "/"
  useEffect(() => {
    if (addressPath === null || window.location.pathname === addressPath) return
    // 들어온 링크의 출처(`ref`)는 그 링크로 연 화면의 것이라, 다른 장소나 밤으로 옮기면 뗀다
    window.history.replaceState(window.history.state, "", `${addressPath}${addressWithoutRef(window.location.search)}${window.location.hash}`)
  }, [addressPath])
  // 달빛 달력의 시각은 지금 보는 장소에서 계산한다. 가볼 만한 곳이 없는 밤처럼 장소가 없으면 출발지(1km로 줄여서),
  // 그것도 없으면 남한의 가운데쯤이다. 국내에서는 어디서 계산해도 그믐이 드는 날은 같고, 시각만 수십 분 안에서 달라진다
  const moonBasis = shownPlace
    ? { position: { lat: shownPlace.latitude, lon: shownPlace.longitude }, name: shownPlace.name }
    : origin
      ? { position: { lat: roundCoordinate(origin.lat), lon: roundCoordinate(origin.lon) }, name: originText }
      : { position: { lat: KOREA_MIDDLE.lat, lon: KOREA_MIDDLE.lon }, name: KOREA_MIDDLE.name }

  // 두 주 안의 유성우나 월식. 출발지(1km로 줄여서)에서 본 값을 받고, 출발지가 없으면 자리 없이 받는다
  const upcoming = useUpcomingEvents(
    origin ? { lat: roundCoordinate(origin.lat), lon: roundCoordinate(origin.lon) } : null,
    ready && tonightDate !== null,
  )
  const notice = tonightDate ? nextNotice(upcoming, tonightDate) : null
  const openEvent = (item: UpcomingEvent) => {
    // 예보가 닿는 밤이면 그 밤의 후보를, 아니면 달빛 달력의 그 날짜를 연다
    if (item.withinForecast && dates.includes(item.night)) openNight(item.night)
    else openMoonAt(item.night)
  }

  // 후보 목록의 밤 고르기. 오늘 밤 탭의 목록 위에 둔다
  const nightPicker =
    dates.length > 0 && shownDate ? (
      <>
        {notice ? <EventNotice item={notice} onOpen={() => openEvent(notice)} /> : null}
        <NightPicker
          dates={dates}
          selected={shownDate}
          onSelect={selectDate}
          levels={levels}
          settled={nightSummary.summary !== null}
          events={nightEvents}
        />
      </>
    ) : null

  const mapTab = (
    <>
      <div className="sec-title">
        <h2>지도에서 고르기</h2>
      </div>
      {/* 좁은 화면의 지도 탭. 장소 화면에서 고른 밤을 따르고, 여기서 고르면 후보 목록의 밤이 바뀐다 */}
      {dates.length > 0 && viewNightDate ? (
        <NightPicker
          dates={dates}
          selected={viewNightDate}
          onSelect={selectDate}
          levels={levels}
          settled={nightSummary.summary !== null}
          events={nightEvents}
        />
      ) : null}
      <MapPanel
        places={places}
        selectedKey={peekKey}
        onClearPick={clearPick}
        topKey={topKey}
        nightDate={viewNightDate}
        placesDate={data?.date ?? null}
        nightLabel={viewNightName}
        onSelect={peekOnMap}
        pick={pick}
        onPick={pickOnMap}
        origin={origin}
        focusTo={reportFocus}
        onOpenReports={openReviews}
        reportRevision={reportRevision}
        mark={reportMark}
        darker={finderMap}
        onSelectDarker={selectDarker}
        closed={data?.closedPlaces ?? null}
        onSelectClosed={openClosure}
        full={mapFull}
        onToggleFull={toggleMapFull}
      >
        {finder ? finderCard : pickCard}
        {peekCard}
      </MapPanel>
      <section className="sec">
        <div className="sec-title">
          <h2>지도 속 장소</h2>
          <p>{shownNightName} 기준</p>
        </div>
        <div className="rows">
          {places.map((place) => (
            <PlaceRow
              key={placeKey(place)}
              place={place}
              selected={placeKey(place) === peekKey}
              onOpen={openPlace}
            />
          ))}
        </div>
      </section>
    </>
  )

  const showAllCandidates = () => setExpandCandidatesAt(Date.now())

  /**
   * 장소 화면 아래 막대의 내용. 왼쪽에 어느 밤, 어디인지를 두 줄로 적고 오른쪽에 "이날 밤에 가기" 알약을 둔다. 로그인 여부와
   * 상관없이 같은 모습이고, 그 밤의 계획이 있으면 막대 전체가 계획한 밤이라는 표시가 되어 누르면 계획으로 간다. 방금 세운 계획이면
   * 별이 한 번 켜진다
   */
  const planAction = (place: NightPlace, date: string, evaluated: boolean, nightLabel: string) => {
    const existing = planList ? planFor(planList.plans, place, date) : null
    if (existing) {
      const depart = plannedDepartLine(existing)
      return (
        <Link
          className="plan-go"
          data-planned=""
          data-fresh={existing.id === freshPlanId ? "" : undefined}
          href={`/plans/${existing.id}`}
          onAnimationEnd={() => setFreshPlanId(null)}
        >
          <StarIcon filled />
          <span>
            이날 밤 계획이 있어요
            {depart ? <small>{depart}</small> : null}
          </span>
          <ChevronIcon />
        </Link>
      )
    }
    return (
      <>
        <span className="plan-ctx">
          <b>{nightLabel}</b>
          <small>{place.name}</small>
        </span>
        <button type="button" className="btn primary plan-go" onClick={() => pressPlan(place, date, evaluated)}>
          <CalendarIcon />
          이날 밤에 가기
        </button>
      </>
    )
  }
  /** 첫 화면 맨 위의 내 계획과 다녀온 밤 묻기. 장소를 골라 보는 동안에는 두지 않는다 */
  const feedbackDue = planList?.feedbackDue.find((plan) => !answeredPlans.includes(plan.id)) ?? null
  const planHead =
    planList && tonightDate && tab === "tonight" && !detailPlace && !entryStep ? (
      <>
        {feedbackDue ? (
          <FeedbackCard
            key={feedbackDue.id}
            plan={feedbackDue}
            tonight={tonightDate}
            onDone={(result) => {
              setAnsweredPlans((ids) => [...ids, feedbackDue.id])
              if (result === "sent") toast({ title: "의견을 남겼어요", description: "남겨 주셔서 고마워요." })
            }}
          />
        ) : null}
        <PlanCards plans={planList.plans} tonight={tonightDate} />
      </>
    ) : null

  /** 장소 카드가 놓이는 칸의 내용 */
  let content: ReactNode
  /** 후보 목록. 오늘 밤 탭에만 있고, 넓은 화면에서는 카드 옆의 칸에, 그보다 좁으면 카드 아래에 놓인다 */
  let candidates: ReactNode = null
  /** 추천을 처음 받는 중이라 기다리는 그림을 보여 주고 있다 */
  let waiting = false
  const refreshing = night.loading ? " refreshing" : ""
  if (tab === "feed" && tonightDate) {
    content = (
      <div className="view">
        <ReviewFeed
          state={feed.state}
          loadMore={feed.loadMore}
          onReload={() => setFeedRefresh((value) => value + 1)}
          tonight={tonightDate}
          opening={openingReport}
          onOpenPlace={(report) => {
            if (report.spotId !== null) void openSpotOfReport({ ...report, spotName: report.spotTitle })
            else if (report.latitude !== null && report.longitude !== null) showReportOnMap({ latitude: report.latitude, longitude: report.longitude })
          }}
          onEdit={editPlaced}
          onRemoved={onReportRemoved}
          onOpenMedia={(report, index) => {
            setMediaView({ items: slidesOf(report), index })
            showSheet("media")
          }}
          onOpenProfile={openProfile}
        />
      </div>
    )
  } else if (night.error) {
    content = <NightError error={night.error} onRetry={reloadNights} />
  } else if (entryPreview) {
    // 주소의 명소를 여는 동안. 서버가 그린 장소 화면을 그대로 두고, 열리면 아래의 장소 화면이 같은 키로 이어받는다.
    // 후보 목록 칸은 비워 두어 카드의 너비가 나중에 바뀌지 않게 한다
    content = (
      <div className="view">
        <PlaceView
          key={`${entryPreview.place.latitude},${entryPreview.place.longitude}/${entryPreview.date}`}
          place={entryPreview.place}
          placeDate={entryPreview.date}
          date={entryPreview.date}
          dates={entryPreview.dates}
          criteria={query}
          showScore={settings.showScore}
          onOpenWhy={openWhy}
          onOpenGuide={openGuide}
          onDateChange={() => {}}
        />
      </div>
    )
  } else if (data && tonightDate) {
    content = (
      <div className={`view${refreshing}`} aria-busy={night.loading}>
        {planHead}
        {tab === "map" ? (
          mapTab
        ) : shownPlace ? (
          <PlaceView
            // 북마크를 빼고 넣으면 키가 바뀌므로 좌표로 묶는다. 같은 장소면 장소 화면에서 고른 밤이 그대로 남는다
            key={placeViewKey ?? undefined}
            place={shownPlace}
            placeDate={data.date}
            date={viewNightDate ?? data.date}
            dates={dates}
            criteria={query}
            save={heroExtras(shownPlace).save}
            rank={rankOf(data, shownPlace)}
            showScore={settings.showScore}
            candidates={
              // 좁은 화면에서는 후보 목록이 장소 화면 아래에 있어 첫 화면에서 보이지 않는다. 그 밤 후보를 맨 위에 한 줄로 둔다
              isDesktop ? null : (
                <CandidateStrip
                  night={data}
                  shownKey={shownKey}
                  otherNight={viewNightDate && viewNightDate !== data.date ? viewNightName : null}
                  onOpenPlace={openPlace}
                  onFollowNight={() => {
                    if (viewNightDate) selectDate(viewNightDate)
                  }}
                  onShowAll={showAllCandidates}
                />
              )
            }
            onOpenMoon={openMoon}
            onOpenWhy={openWhy}
            onOpenGuide={openGuide}
            planAction={planAction}
            onDateChange={(date) => {
              if (date !== viewNightDate) reportEvent("NIGHT_CHANGE")
              if (placeViewKey) setPlaceNight({ key: placeViewKey, date })
            }}
            // 명소는 그 명소의 후기, 명소가 아닌 자리(직접 고른 위치의 북마크)는 그 좌표 근처의 후기를 보여 준다
            reviews={{
              revision: reportRevision,
              tonight: tonightDate,
              onOpenAll: () =>
                openReviews(
                  shownPlace.spotId !== undefined
                    ? { spotId: shownPlace.spotId, name: shownPlace.name, lat: shownPlace.latitude, lon: shownPlace.longitude }
                    : { lat: shownPlace.latitude, lon: shownPlace.longitude, name: shownPlace.name },
                ),
              onWrite: () =>
                shownPlace.spotId !== undefined
                  ? openReport({ spotId: shownPlace.spotId, name: shownPlace.name })
                  : openPointReport({ lat: shownPlace.latitude, lon: shownPlace.longitude, name: shownPlace.name }),
              onOpenMedia: (items, index) => {
                setMediaView({ items, index })
                showSheet("media")
              },
              onOpenProfile: openProfile,
              onEdit: (report) =>
                shownPlace.spotId !== undefined
                  ? report.spotId === null
                    ? editAdjacent(report)
                    : openReport({ spotId: shownPlace.spotId, name: shownPlace.name, initialNight: report.nightDate })
                  : editPlaced(report as PlacedReport),
              onRemoved: onReportRemoved,
            }}
          />
        ) : (
          // 가볼 만한 곳이 없는 밤. 그 사정과 다른 밤을 먼저 알린다
          <NightCard
            night={data}
            tonightDate={tonightDate}
            selected={null}
            extras={heroExtras}
            onOpenMoon={openMoon}
            onOpenWhy={openWhy}
            onOpenGuide={openGuide}
            showScore={settings.showScore}
            nextLine={nextLine}
          />
        )}
        {/* 목록이 옆 칸에 있으면 장소 카드 아래가 글의 끝이라 여기에 두고, 아니면 후보 목록 아래에 둔다 */}
        {isWide && tab === "tonight" ? <GuideLinks /> : null}
      </div>
    )
  } else {
    content = <NightSkeleton />
    waiting = true
  }
  // 장소 화면은 좁은 화면에서 목록을 덮는 한 화면이다. 넓은 화면에서는 목록이 옆 칸에 그대로 있다
  if (data && tonightDate && !night.error && tab === "tonight") {
    candidates = (
      <>
        <MySection night={data} mine={mine} onOpen={openPlace} />
        <NightCandidates
        night={data}
        tonightDate={tonightDate}
        isAuthenticated={isAuthenticated}
        origin={origin}
        shownKey={shownKey}
        beside={isWide}
        expandAt={expandCandidatesAt}
        onOpenPlace={openPlace}
        onOpenSettings={openSettings}
        onOpenOrigin={openOrigin}
        onLogin={() => askLogin({ kind: "none" })}
        picker={nightPicker}
        guides={isWide ? null : <GuideLinks />}
        footer={
          <p className="credit-line links">
            <button type="button" className="linkish" onClick={openSources}>
              추천 기준과 출처
            </button>
          </p>
        }
        />
      </>
    )
  }


  return (
    <div className="bb">
      <header className="top">
        <div className="brand">
          {/* 새 창으로 열거나 주소를 복사할 수 있게 링크로 두고, 누르면 다시 받지 않고 화면 안에서 처음으로 돌아간다 */}
          <a
            href="/"
            className="home-link"
            aria-label="처음으로"
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
              event.preventDefault()
              goHome()
            }}
          >
            <img src="/icons/wordmark.svg" alt="" width={86} height={30} />
          </a>
          <span className="slogan">오늘 밤, 별 볼 일 있나요?</span>
        </div>
        {/* 넓은 화면의 탭. 지도는 늘 왼쪽에 있어서 추천과 후기만 오간다 */}
        <nav className="topnav" role="tablist" aria-label="보기">
          <button type="button" role="tab" aria-selected={tab !== "feed"} onClick={() => selectTab("tonight")}>
            추천
          </button>
          <button type="button" role="tab" aria-selected={tab === "feed"} onClick={() => selectTab("feed")}>
            후기
          </button>
        </nav>
        <button type="button" className="where" title="출발 위치 바꾸기" onClick={openOrigin}>
          <PinIcon />
          <span>{originText}</span>
        </button>
        <AccountButton
          pending={isInitializing}
          onLogin={() => askLogin({ kind: "none" })}
          onEditNickname={() => {
            setNicknameWelcome(false)
            showSheet("nickname")
          }}
          onChangePassword={() => showSheet("password")}
          onManageGear={() => showSheet("gear")}
          onWithdraw={() => showSheet("withdraw")}
        />
        {/* 달력과 사진 안내는 머리에 두지 않는다. 아이콘만으로는 무엇인지 읽히지 않아서, 필요해지는 자리(장소 화면)에 둔다 */}
        <button type="button" className="gear" aria-label="설정" title="설정" onClick={openSettings}>
          <SettingsIcon />
        </button>
      </header>
      {/* 좁은 화면에서 추천(장소 화면과 후보 목록)과 지도, 후기를 오간다. 이름은 넓은 화면의 머리 탭과 맞춘다.
          넓은 화면에서는 지도가 늘 왼쪽에 있어 두지 않는다 */}
      <nav className="nav only-m" role="tablist" aria-label="보기">
        <button type="button" role="tab" aria-selected={tab === "tonight"} onClick={() => selectTab("tonight")}>
          <TonightTabIcon />
          추천
        </button>
        <button type="button" role="tab" aria-selected={tab === "map"} onClick={() => selectTab("map")}>
          <MapTabIcon />
          지도
        </button>
        <button type="button" role="tab" aria-selected={tab === "feed"} onClick={() => selectTab("feed")}>
          <FeedTabIcon />
          후기
        </button>
      </nav>
      <div className="stage">
        <section className="mapcol" aria-label="지도">
          {isDesktop ? (
            <MapPanel
              places={places}
              selectedKey={shownKey}
              topKey={topKey}
              nightDate={viewNightDate}
              placesDate={data?.date ?? null}
              nightLabel={viewNightName}
              // 화면 가득 펼친 동안은 오른쪽 장소 화면이 가려져 있어서 지도 위에 미리보기를 띄운다
              onSelect={mapFull ? peekOnMap : openFromMap}
              pick={pick}
              onPick={pickOnMap}
              onClearPick={clearPick}
              origin={origin}
              focusTo={reportFocus && (!mapFocus || reportFocus.at > mapFocus.at) ? reportFocus : mapFocus}
              onOpenReports={openReviews}
              reportRevision={reportRevision}
              mark={reportMark}
              darker={finderMap}
              onSelectDarker={selectDarker}
              closed={data?.closedPlaces ?? null}
              onSelectClosed={openClosure}
              full={mapFull}
              onToggleFull={toggleMapFull}
            >
              {finder ? finderCard : pickCard}
              {/* 그 밤의 예보는 오른쪽 장소 화면에 있으므로, 지도 위에는 이름과 하늘 밝기만 둔다 */}
              {mapFull ? (
                peekCard
              ) : peekPlace && !pick ? (
                <div className="peek pickcard">
                  <div className="nm">{peekPlace.name}</div>
                  {peekPlace.viewpoint ? <div className="sb">{peekPlace.viewpoint}</div> : null}
                  <PickSky state={peekSky} />
                  <div className="pick-actions">
                    <button type="button" className="btn wide pick-darker" onClick={() => findDarkerFromSpot(peekPlace)}>
                      <FlaskIcon />
                      더 어두운 곳 찾기
                    </button>
                  </div>
                  <button type="button" className="x-btn" aria-label="닫기" onClick={() => setPeekKey(null)}>
                    <CloseIcon />
                  </button>
                </div>
              ) : null}
            </MapPanel>
          ) : null}
        </section>
        {/* 오늘 밤 탭은 카드와 목록 두 칸이다. 처음 받는 동안에는 목록이 없으니 기다리는 그림이 두 칸을 다 쓴다 */}
        <div className="panel" ref={panelRef} data-cols={tab === "tonight" && !waiting ? "2" : "1"}>
          <main className="view" ref={cardRef}>
            {content}
          </main>
          {tab === "tonight" && !waiting ? (
            <aside className={`view side${refreshing}`} aria-label={`${shownNightName} 후보`}>
              {candidates}
            </aside>
          ) : null}
        </div>
      </div>
      {sheet === "settings" ? (
        <SettingsSheet
          settings={settings}
          originText={originText}
          hasOrigin={origin !== null}
          onChange={settingsState.update}
          alerts={alerts}
          onAlertsOn={() => (isAuthenticated ? void alerts.enable() : askLogin({ kind: "alerts" }))}
          onAlertsOff={() => {
            if (isAuthenticated && alerts.phase === "on") void alerts.disable()
          }}
          onAlertLevel={(level) => void alerts.changeLevel(level)}
          placeAlerts={placeAlerts.alerts}
          onPlaceAlert={(bookmarkId, enabled) =>
            void placeAlerts.change(bookmarkId, enabled).catch(() =>
              toast({ title: "알림을 바꾸지 못했어요", description: "잠시 뒤에 다시 시도해 주세요.", variant: "destructive" }),
            )
          }
          onOpenOrigin={openOrigin}
          onOpenSources={openSources}
          onOpenFirstGuide={openFirstGuide}
          onOpenFeedback={() => showSheet("feedback")}
          onClose={closeSheet}
        />
      ) : null}
      {sheet === "plan" && planTarget && isAuthenticated ? (
        <PlanSheet
          target={planTarget}
          onCreated={(plan) => {
            showSheet(null)
            setPlanRevision((value) => value + 1)
            setFreshPlanId(plan.id)
            toast({ title: "계획을 세웠어요", description: `${plan.place.name}, ${planTarget.nightLabel}` })
          }}
          onOpenExisting={() => {
            showSheet(null)
            void plansApi
              .list()
              .then((list) => {
                // 밤 하나에 계획은 하나다. 다른 곳으로 세워 둔 그 밤의 계획을 연다
                const found = list.plans.find((plan) => plan.date === planTarget.date)
                if (found) router.push(`/plans/${found.id}`)
                else setPlanRevision((value) => value + 1)
              })
              .catch(() => setPlanRevision((value) => value + 1))
          }}
          onClose={closeSheet}
        />
      ) : null}
      {sheet === "feedback" ? (
        <FeedbackSheet
          onSent={() => {
            showSheet(null)
            toast({ title: "의견을 보냈어요", description: "보내 주셔서 고마워요." })
          }}
          onClose={closeSheet}
        />
      ) : null}
      {sheet === "origin" ? (
        <OriginSheet
          origin={settings.origin}
          geoStatus={geo.status}
          gpsArea={gpsArea}
          onChange={(next) => settingsState.update({ origin: next })}
          onClose={closeSheet}
        />
      ) : null}
      {sheet === "sources" ? <SourcesSheet onClose={closeSheet} /> : null}
      {sheet === "guide" ? <GuideSheet onClose={closeSheet} /> : null}
      {sheet === "why" && whyPlace ? <WhyWindowSheet place={whyPlace} onClose={closeSheet} /> : null}
      {sheet === "firstGuide" ? (
        <FirstGuideSheet redScreen={settings.redScreen} onRedScreen={(on) => settingsState.update({ redScreen: on })} onClose={closeSheet} />
      ) : null}
      {sheet === "moon" ? (
        <MoonSheet
          position={moonBasis.position}
          placeName={moonBasis.name}
          forecastDates={dates}
          initialDate={moonDate}
          onOpenNight={openNight}
          onClose={closeSheet}
        />
      ) : null}
      {sheet === "week" && pick ? (
        <Sheet title={`${pickName}의 앞으로 7일`} onClose={closeSheet}>
          <WeekOutlook
            position={pick}
            criteria={query}
            nightActions={(date) => (
              <button type="button" className="btn" onClick={() => openNight(date)}>
                이날 밤의 추천 순위 보기
              </button>
            )}
          />
        </Sheet>
      ) : null}
      {sheet === "closure" && closure ? <ClosureSheet target={closure} onClose={closeSheet} /> : null}
      {sheet === "login" ? (
        <LoginSheet
          reason={
            afterLogin?.kind === "saveSpot" || afterLogin?.kind === "savePick"
              ? "save"
              : afterLogin?.kind === "alerts" || afterLogin?.kind === "nextNightAlert"
                ? "alerts"
                : afterLogin?.kind === "plan"
                  ? "plan"
                  : undefined
          }
          onClose={() => {
            showSheet(null)
            setAfterLogin(null)
          }}
          onDone={finishLogin}
          onLeave={rememberBeforeLeaving}
        />
      ) : null}
      {sheet === "nickname" && isAuthenticated ? (
        <NicknameSheet
          current={nickname}
          welcome={nicknameWelcome}
          onClose={closeNickname}
          onDone={(name) => {
            closeNickname()
            toast({ title: "닉네임을 바꿨어요", description: `이제 ${name}님으로 보여요.` })
          }}
        />
      ) : null}
      {sheet === "password" && isAuthenticated ? (
        <PasswordSheet
          onClose={closeSheet}
          onDone={() => {
            showSheet(null)
            toast({ title: "비밀번호를 바꿨어요", description: "다른 기기에서는 로그아웃됐어요." })
          }}
        />
      ) : null}
      {sheet === "withdraw" && isAuthenticated ? (
        <WithdrawSheet
          provider={typeof authProvider === "string" ? authProvider : undefined}
          onClose={closeSheet}
          onDone={() => {
            showSheet(null)
            toast(WITHDRAWN_TOAST)
          }}
        />
      ) : null}
      {reviewsTarget && tonightDate ? (
        <ReviewsScreen
          // 다른 곳의 후기 화면으로 바뀌면 범위와 받은 쪽을 처음부터 다시 시작한다
          key={`${reviewsTarget.spotId ?? ""}/${reviewsTarget.lat},${reviewsTarget.lon}`}
          target={reviewsTarget}
          tonight={tonightDate}
          revision={reportRevision}
          onWrite={() =>
            reviewsTarget.spotId !== undefined
              ? openReport({ spotId: reviewsTarget.spotId, name: reviewsTarget.name })
              : openPointReport({ lat: reviewsTarget.lat, lon: reviewsTarget.lon, name: reviewsTarget.name })
          }
          onEdit={(report) => {
            if (report.spotId === null) editAdjacent(report)
            else if (reviewsTarget.spotId !== undefined) {
              openReport({ spotId: reviewsTarget.spotId, name: reviewsTarget.name, initialNight: report.nightDate })
            }
          }}
          onEditPlaced={editPlaced}
          onShowOnMap={showReportOnMap}
          onRemoved={onReportRemoved}
          onOpenMedia={(report, index) => {
            setMediaView({ items: slidesOf(report), index })
            showSheet("media")
          }}
          onOpenProfile={openProfile}
          onClose={closeReviews}
        />
      ) : null}
      {/* 후기 화면이나 장소 화면의 사진·후기 탭에서 연다 */}
      {profileMember !== null && tonightDate ? (
        <ProfileScreen
          key={profileMember}
          memberId={profileMember}
          tonight={tonightDate}
          opening={openingReport}
          onOpenSpot={(report) => void openSpotOfReport(report)}
          onOpenMedia={(report, index) => {
            setMediaView({ items: slidesOf(report), index })
            showSheet("media")
          }}
          onClose={closeProfile}
        />
      ) : null}
      {sheet === "report" && reportTarget && tonightDate ? (
        <PanelLayerContext.Provider value={panelLayer}>
          <ReportSheet
            key={reportTarget.kind === "spot" ? `spot/${reportTarget.spotId}` : `point/${reportTarget.editing?.reportId ?? "new"}`}
            target={reportTarget}
            tonight={tonightDate}
            onDone={(kind, failedUploads) => {
              showSheet(null)
              setReportRevision((value) => value + 1)
              if (kind === "partial") {
                toast({
                  title: "후기를 남겼어요",
                  description: `사진이나 영상 ${failedUploads}개는 올리지 못했어요. 수정에서 다시 붙여 주세요.`,
                  variant: "destructive",
                })
                return
              }
              toast({ title: kind === "saved" ? "후기를 남겼어요" : "후기를 지웠어요", description: reportTarget.name })
            }}
            onFailed={(reason) =>
              toast({ title: "후기를 남기지 못했어요", description: reason ?? "잠시 뒤에 다시 시도해 주세요.", variant: "destructive" })
            }
            onBusyChange={(busy) => {
              reportBusy.current = busy
            }}
            onClose={closeSheet}
          />
        </PanelLayerContext.Provider>
      ) : null}
      {sheet === "media" && mediaView && tonightDate ? (
        <MediaSheet
          items={mediaView.items}
          index={mediaView.index}
          tonight={tonightDate}
          loggedIn={isAuthenticated}
          myNickname={isAuthenticated ? nickname : null}
          onIndex={(index) => setMediaView((current) => (current ? { ...current, index } : current))}
          onNeedLogin={() => askLogin({ kind: "none" })}
          onFlagged={(result, message) =>
            toast(
              result === "done"
                ? { title: "신고했어요", description: "세 사람이 신고하면 가려지고 운영자가 살펴봐요." }
                : result === "duplicate"
                  ? { title: "이미 신고한 사진이에요" }
                  : { title: "신고하지 못했어요", description: message || "잠시 뒤에 다시 시도해 주세요.", variant: "destructive" },
            )
          }
          onClose={closeSheet}
        />
      ) : null}
      {sheet === "gear" && isAuthenticated ? (
        <PanelLayerContext.Provider value={panelLayer}>
          <GearSheet onClose={closeSheet} />
        </PanelLayerContext.Provider>
      ) : null}
      {sheet === "save" && pick ? (
        <SavePlaceSheet
          position={pick}
          defaultName={pick.name}
          area={pick.address || pickArea}
          onSave={savePicked}
          onClose={closeSheet}
        />
      ) : null}
    </div>
  )
}

/**
 * 목록 화면 위의 한 줄. 두 주 안에 유성우나 월식이 있으면 이름과 밤을 알리고, 누르면 그 밤을 연다.
 * ZHR은 이상적인 하늘의 값이라고 붙여 그대로 적는다. 실제로 보일 수를 셈하지 않는다(백엔드 docs/SCORING.md).
 */
function EventNotice({ item, onOpen }: { item: UpcomingEvent; onOpen: () => void }) {
  return (
    <button type="button" className="event-notice" onClick={onOpen}>
      <MeteorIcon />
      <span>
        <b>
          {item.event.name} · {eventNightName(item.night)}
        </b>
        {item.event.zhr !== undefined ? <small>{zhrText(item.event.zhr)}</small> : null}
      </span>
      <ChevronIcon />
    </button>
  )
}

/** 길이 막힌 밤의 명소를 경고창에 띄울 모양으로. `closedOn`으로 막힌 것을 확인한 장소에만 쓴다 */
function closureOf(place: WeekPlace, name: string): ClosureTarget {
  return {
    name,
    closedFrom: place.closedFrom ?? "",
    closedUntil: place.closedUntil ?? "",
    notice: place.closureNotice,
    spotId: place.spotId,
    latitude: place.latitude,
    longitude: place.longitude,
  }
}
