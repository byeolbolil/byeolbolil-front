"use client"

import { useRef, useState, type ReactNode } from "react"
import { cloudFact, dewFact, levelReason, moonFact, skyFact, type QuickFact } from "@/lib/tonight/facts"
import type { PhotoSummary } from "@/lib/tonight/photo-summary"
import { tagNames } from "@/lib/tonight/map-filter"
import { directionsUrl, joinParts, regionOf, travelText } from "@/lib/tonight/place"
import { spotPhoto } from "@/lib/tonight/spot-photos"
import { windowText } from "@/lib/tonight/time"
import { eventFact, eventPath, milkyWayFact } from "@/lib/tonight/sky-events"
import type { NightPlace } from "@/lib/tonight/types"
import { levelText } from "@/lib/tonight/wording"
import { average, windowHours } from "@/lib/tonight/hours"
import { CloudSky, HumidityDrop, MoonPhase, ScoreRing } from "./gauges"
import { HeroPhotos } from "./hero-photos"
import { CameraIcon, ChevronIcon, MeteorIcon, MilkyWayIcon, MoonIcon, PinIcon, SkyIcon } from "./icons"
import { NightBand } from "./night-band"
import { PlaceAbout } from "./place-about"
import { Rating } from "./rating"
import { SkyArt } from "./sky-art"

interface HeroCardProps {
  place: NightPlace
  /** 이름 위에 작게 적는 말. "오늘 밤 가장 좋은 곳" 같은 것 */
  eyebrow: string
  /** 저장 버튼. 사진을 가리지 않게 사진 바로 아래, 등급을 설명하는 줄의 오른쪽에 둔다 */
  save?: ReactNode
  /** 첫 탭의 이름. 보고 있는 밤의 이름("오늘 밤", "내일 밤")이다 */
  nightLabel?: string
  /** 달 칸을 누르면 달빛 달력을 연다. 달이 걸리는 밤에 달 없는 밤이 언제인지 찾아가게 한다 */
  onOpenMoon?: () => void
  /** 추천 시간 옆의 물음표. 이 시간을 왜 골랐는지 하룻밤을 훑어 보여 주는 도움말을 연다 */
  onOpenWhy?: (place: NightPlace) => void
  /** 길찾기 옆의 별 사진 찍는 법. 갈 곳을 정한 뒤에 필요한 것이라 여기에 둔다 */
  onOpenGuide?: () => void
  /** 길찾기 옆의 공유 버튼 */
  share?: ReactNode
  /** 은하수 중심이 다시 보이기 시작하는 밤. 그 밤에 뜨지 않을 때 "언제부터"를 적는다. 모르면 비워 둔다 */
  milkyWayNext?: string | null
  /** 다녀온 사람들이 올린 공개 사진. 있으면 맨 위 그림 대신 이 사진을 넘겨 본다 */
  photos?: PhotoSummary | null
  /** 사진·후기 탭. 장소 화면에만 있다 */
  photosTab?: { label: string; content: ReactNode }
  /** 고른 탭. 넘기면 바깥이 들고 있고(밤을 바꿔도 남는다), 안 넘기면 카드가 스스로 든다 */
  tab?: CardTab
  onTabChange?: (tab: CardTab) => void
  /**
   * 관측 점수를 숫자로 보일지. 설정의 고급에서 켠 사람에게만 보인다. 점수는 같은 등급 안의 순서를 정하는 값이라
   * 등급 옆에 숫자로 두면 등급과 다른 말을 하는 것처럼 읽힌다(`docs/decisions.md` 2026-12-02)
   */
  showScore?: boolean
  /** 모레부터의 밤이라 예보가 바뀌기 쉬운지. 결론 줄 아래에 알린다(`lib/tonight/forecast-confidence.ts`) */
  changeable?: boolean
  /** 길찾기를 보통 버튼으로 둘지. 장소 화면은 아래 막대의 이날 밤에 가기가 강조색 버튼이라 길찾기를 낮춘다 */
  quietDirections?: boolean
}

export type CardTab = "tonight" | "photos" | "place"

/**
 * 장소 하나의 밤 하나. 사진과 이름, 등급과 그 이유는 늘 보이고, 그 아래를 탭 둘로 나눈다.
 * 첫 탭은 볼 시간과 밤 띠, 구름, 달, 하늘(고급에서 켜면 점수도)이고, 장소 탭은 그곳이 어떤 곳인지다. 다른 밤은 카드 위의 날짜 줄로 고른다.
 * 명소는 이름 아래에 실제로 차를 대고 보는 지점을 적는다. "합천 황매산"만으로는 어디로 가야 할지 알 수 없다.
 * 사진을 구하지 못한 장소는 다른 곳의 사진을 빌려 쓰지 않고, 오늘 밤 조건으로 그린 하늘 그림을 보여준다.
 */
export function HeroCard({
  place,
  eyebrow,
  save,
  share,
  nightLabel = "오늘 밤",
  onOpenMoon,
  onOpenWhy,
  onOpenGuide,
  milkyWayNext,
  photos,
  photosTab,
  tab: tabProp,
  onTabChange,
  showScore = false,
  changeable = false,
  quietDirections = false,
}: HeroCardProps) {
  const [scrubbed, setScrubbed] = useState<number | null>(null)
  const [ownTab, setOwnTab] = useState<CardTab>("tonight")
  const tabsRef = useRef<HTMLDivElement>(null)
  const chosen = tabProp ?? ownTab
  const setTab = (next: CardTab) => {
    setOwnTab(next)
    onTabChange?.(next)
  }
  const userPhotos = photos && photos.latest.length > 0 ? photos : null
  const photo = userPhotos ? null : spotPhoto(place)
  const scrubbedHour = scrubbed === null ? undefined : place.hours[scrubbed]
  // 밤 띠를 훑으면 그 시각의 구름량만큼 사진을 덮는다. 그림은 스스로 그 시각의 하늘을 그린다
  const veil = scrubbedHour ? scrubbedHour.cloudCover / 100 : 0
  const moon = moonFact(place)
  const cloud = cloudFact(place)
  const sky = skyFact(place)
  const milkyWay = milkyWayFact(place, milkyWayNext)
  const events = (place.events ?? []).map((event) => ({ id: event.id, ...eventFact(event) }))
  // 요약 옆의 작은 그림에 쓰는 값. 추천 시간이 없으면 어두운 시간 전체로 본다
  const inWindow = windowHours(place.hours, place.bestWindow)
  const basis = inWindow.length > 0 ? inWindow : place.hours.filter((hour) => hour.dark)
  const cloudCover = basis.length > 0 ? Math.round(basis.reduce((sum, hour) => sum + hour.cloudCover, 0) / basis.length) : null
  const moonUp = basis.some((hour) => hour.moonUp)
  const score = average(basis, (hour) => hour.score)
  const humidity = average(basis, (hour) => hour.relativeHumidity)
  const hasAbout = Boolean(
    place.description ||
      place.guide ||
      place.caution ||
      place.amenities ||
      place.links?.length ||
      place.points?.length ||
      place.videos?.length,
  )
  const tabs: Array<{ value: CardTab; label: string }> = [
    { value: "tonight", label: nightLabel },
    ...(photosTab ? [{ value: "photos" as const, label: photosTab.label }] : []),
    ...(hasAbout ? [{ value: "place" as const, label: "장소" }] : []),
  ]
  // 고른 탭이 이 장소에 없으면(장소 소개가 없는 곳) 첫 탭을 보여 준다
  const tab = tabs.some((option) => option.value === chosen) ? chosen : "tonight"
  // 맨 위 사진을 누르면 사진·후기 탭을 열고 탭이 보이는 데까지 내린다
  const openPhotos = photosTab
    ? () => {
        setTab("photos")
        requestAnimationFrame(() => tabsRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }))
      }
    : undefined

  return (
    <article className="tonight">
      <div className="sky" data-photos={userPhotos ? "user" : undefined}>
        {userPhotos ? (
          <HeroPhotos summary={userPhotos} veil={veil} onOpen={openPhotos} />
        ) : photo ? (
          <>
            {/* 정적 자산을 그대로 보여준다. next/image 최적화는 꺼져 있다(next.config.mjs) */}
            <img className="photo" src={photo.src} alt={photo.alt} loading="lazy" />
            <div className="veil" style={{ opacity: veil }} aria-hidden="true" />
          </>
        ) : (
          <SkyArt place={place} hour={scrubbedHour} />
        )}
        <div className="shade" aria-hidden="true" />
        {photo ? (
          <a className="photo-credit" href={photo.url} target="_blank" rel="noopener noreferrer" title={photo.credit}>
            사진: {photo.credit}
          </a>
        ) : null}
        <Rating level={place.level} />
        <div className="sky-text">
          <div className="eyebrow">{eyebrow}</div>
          <h1>{place.name}</h1>
          {place.viewpoint ? (
            <div className="spot">
              <PinIcon />
              {place.viewpoint}
            </div>
          ) : null}
          <div className="sub">
            {joinParts([regionOf(place.address), travelText(place.travel), place.type === "BOOKMARK" && "북마크", ...tagNames(place.tags)])}
          </div>
        </div>
      </div>
      <div className="tonight-body">
        <div className="why-row">
          <p className="why" data-level={place.level}>
            <b>{levelText(place.level)}</b>
            {levelReason(place)}
            {changeable ? <span className="why-change">예보는 바뀔 수 있어요</span> : null}
          </p>
          {save}
        </div>
        {tabs.length > 1 ? (
          <div className="card-tabs" role="tablist" aria-label="장소 카드" ref={tabsRef}>
            {tabs.map((option) => (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={tab === option.value}
                onClick={() => setTab(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        ) : null}
        {tab === "tonight" ? (
          <>
            {place.bestWindow ? (
              <div className="time-row">
                <div>
                  <div className="label">이 시간에 보세요</div>
                  <div className="bigtime">
                    {windowText(place.bestWindow)}
                    {onOpenWhy ? (
                      <button type="button" className="why-open" aria-label="왜 이 시간인지 보기" onClick={() => onOpenWhy(place)}>
                        <span aria-hidden="true">?</span>
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="hours">{place.bestWindow.hours}시간 동안 맑아요</div>
              </div>
            ) : null}
            <NightBand place={place} showScore={showScore} onScrub={setScrubbed} />
            <ul className="quick">
              {showScore ? (
                <li>
                  <ScoreRing score={score} />
                  <div>
                    <b>{score === null ? "점수 없음" : `${score}점`}</b>
                    <span>관측 점수</span>
                  </div>
                </li>
              ) : null}
              <li>
                <CloudSky cloudCover={cloudCover} />
                <div>
                  <b>{cloud.title}</b>
                  <span>{cloud.detail}</span>
                </div>
              </li>
              {moon ? (
                <li className={onOpenMoon ? "tap" : undefined}>
                  {onOpenMoon ? (
                    <button type="button" aria-label={`${moon.title}. 달빛 달력 보기`} onClick={onOpenMoon}>
                      <MoonFactBody place={place} moonUp={moonUp} title={moon.title} detail={moon.detail} link />
                    </button>
                  ) : (
                    <MoonFactBody place={place} moonUp={moonUp} title={moon.title} detail={moon.detail} />
                  )}
                </li>
              ) : null}
              <FactCell key={`sky-${place.type}-${place.id}`} icon={<SkyIcon />} fact={sky} />
              {milkyWay ? (
                <li>
                  <MilkyWayIcon />
                  <div>
                    <b>{milkyWay.title}</b>
                    <span>{milkyWay.detail}</span>
                  </div>
                </li>
              ) : null}
              {/* 현상의 칸을 누르면 그 현상의 페이지(달, 유성이 나오는 쪽, 그 밤 맑을 곳)가 열린다 */}
              {events.map((event) => (
                <li key={event.id} className="event tap">
                  <a href={eventPath(event.id)} aria-label={`${event.title}. ${event.detail}. 현상 자세히 보기`}>
                    <MeteorIcon />
                    <div>
                      <b>
                        {event.title}
                        <ChevronIcon />
                      </b>
                      <span>{event.detail}</span>
                    </div>
                  </a>
                </li>
              ))}
              {place.notes.includes("DEW") ? (
                <FactCell key={`dew-${place.type}-${place.id}`} icon={<HumidityDrop humidity={humidity} />} fact={dewFact(humidity)} />
              ) : null}
            </ul>
            <div className="actions">
              <a className={quietDirections ? "btn" : "btn primary"} href={directionsUrl(place)} target="_blank" rel="noopener noreferrer">
                길찾기
              </a>
              {share}
              {onOpenGuide ? (
                <button type="button" className="btn" onClick={onOpenGuide}>
                  <CameraIcon />
                  별 사진 찍는 법
                </button>
              ) : null}
            </div>
          </>
        ) : null}
        {tab === "photos" && photosTab ? photosTab.content : null}
        {/* 장소 탭을 고르지 않았어도 소개는 숨겨 둔 채로 그린다. 처음 받는 HTML에 소개와 가는 법이 들어 있어 검색 로봇이
            읽는다. 탭을 누르면 보이는 것과 같은 글이다. 보일 때는 새로 그려서 영상 줄이 제 너비를 다시 잰다 */}
        {hasAbout ? (
          <PlaceAbout
            key={tab === "place" ? "shown" : "hidden"}
            hidden={tab !== "place"}
            name={place.name}
            description={place.description}
            guide={place.guide}
            caution={place.caution}
            links={place.links}
            points={place.points}
            videos={place.videos}
            amenities={place.amenities}
          />
        ) : null}
      </div>
    </article>
  )
}

/**
 * 장소 카드의 짧은 설명 칸. 할 일(`fact.tip`)이 있으면 칸 전체가 버튼이 되어 누를 때마다 그 한 줄을 펼치고 접는다.
 * 펼친 칸은 한 줄을 다 써서 할 일이 좁은 칸에서 여러 줄로 꺾이지 않게 한다
 */
function FactCell({ icon, fact }: { icon: ReactNode; fact: QuickFact }) {
  const [open, setOpen] = useState(false)
  if (!fact.tip) {
    return (
      <li>
        {icon}
        <div>
          <b>{fact.title}</b>
          <span>{fact.detail}</span>
        </div>
      </li>
    )
  }
  return (
    <li className="tap more" data-open={open ? "true" : undefined}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {icon}
        <div>
          <b>
            {fact.title}
            <ChevronIcon />
          </b>
          <span>{fact.detail}</span>
          {open ? <span className="fact-tip">{fact.tip}</span> : null}
        </div>
      </button>
    </li>
  )
}

/** 장소 카드의 달 칸 내용. `link`면 제목 뒤에 꺾쇠를 붙여 눌러지는 칸인 것을 알린다. 칸이 좁아서 꺾쇠에 따로 자리를 주지 않는다 */
function MoonFactBody({
  place,
  moonUp,
  title,
  detail,
  link = false,
}: {
  place: NightPlace
  moonUp: boolean
  title: string
  detail: string
  link?: boolean
}) {
  return (
    <>
      {place.moon ? <MoonPhase moon={place.moon} brightness={place.moonBrightness} up={moonUp} /> : <MoonIcon />}
      <div>
        <b>
          {title}
          {link ? <ChevronIcon /> : null}
        </b>
        <span>{detail}</span>
      </div>
    </>
  )
}
