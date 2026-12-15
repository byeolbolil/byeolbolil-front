"use client"

import { useEffect, useState } from "react"
import { fetchMoon, type MoonCalendar, type MoonCalendarNight } from "@/lib/tonight/api"
import { moonPhaseName, moonTimesText } from "@/lib/tonight/moon"
import {
  calendarNightName,
  calendarWeeks,
  durationText,
  frameTicks,
  moonlessSpansText,
  nightFrame,
  nightStrip,
  type NightFrame,
} from "@/lib/tonight/moon-calendar"
import type { Coordinates } from "@/lib/tonight/settings"
import { eventFact, eventPath, milkyWayFact } from "@/lib/tonight/sky-events"
import { MoonPhase } from "./gauges"
import { MeteorIcon, MilkyWayIcon } from "./icons"
import { Sheet } from "./sheet"

interface MoonSheetProps {
  /** 시각을 계산할 자리. 지금 보는 장소, 없으면 출발지다 */
  position: Coordinates
  /** 그 자리의 이름. 시각이 어느 곳 기준인지 알린다 */
  placeName: string
  /** 예보가 있는 밤. 이 밤을 고르면 그 밤의 예보로 가는 버튼을 보여 준다 */
  forecastDates: readonly string[]
  /** 먼저 고를 밤. 목록 화면의 현상 안내에서 예보가 닿지 않는 밤을 눌렀을 때 그 날짜다. 없으면 오늘 밤이다 */
  initialDate?: string | null
  onOpenNight: (date: string) => void
  onClose: () => void
}

type State = { status: "loading" } | { status: "ready"; calendar: MoonCalendar } | { status: "error" }

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"]

/**
 * 앞으로 6주의 달. 칸마다 달 모양과, 저녁부터 아침까지를 가로로 편 띠를 그린다.
 * 띠는 하늘이 어두운 동안 옅은 달빛 색으로, 그 가운데 달이 없는 동안 푸른빛으로 칠해서, 얼마나 길게와 언제를 함께 보여 준다.
 * 칸을 누르면 아래에 그 밤의 달 없는 구간과 달이 뜨고 지는 시각을 적는다. 날씨는 보지 않는다.
 */
export function MoonSheet({ position, placeName, forecastDates, initialDate = null, onOpenNight, onClose }: MoonSheetProps) {
  const [state, setState] = useState<State>({ status: "loading" })
  const [selected, setSelected] = useState<string | null>(initialDate)
  const { lat, lon } = position

  useEffect(() => {
    const controller = new AbortController()
    fetchMoon({ lat, lon }, controller.signal)
      .then((calendar) => setState({ status: "ready", calendar }))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return
        setState({ status: "error" })
      })
    return () => controller.abort()
  }, [lat, lon])

  return (
    <Sheet title="달빛 달력" onClose={onClose} wide>
      {state.status === "ready" && state.calendar.nights.length > 0 ? (
        <Calendar
          calendar={state.calendar}
          selected={
            selected && state.calendar.nights.some((item) => item.date === selected) ? selected : state.calendar.nights[0].date
          }
          onSelect={setSelected}
          placeName={placeName}
          forecastDates={forecastDates}
          onOpenNight={onOpenNight}
        />
      ) : (
        <p className="calm">{state.status === "error" ? "달력을 불러오지 못했어요." : "달을 살펴보는 중이에요."}</p>
      )}
    </Sheet>
  )
}

function Calendar({
  calendar,
  selected,
  onSelect,
  placeName,
  forecastDates,
  onOpenNight,
}: {
  calendar: MoonCalendar
  selected: string
  onSelect: (date: string) => void
  placeName: string
  forecastDates: readonly string[]
  onOpenNight: (date: string) => void
}) {
  const { nights, startDate } = calendar
  const frame = nightFrame(nights)
  const night = nights.find((item) => item.date === selected) ?? nights[0]
  const spans = moonlessSpansText(night)
  const moonTimes = moonTimesText(night.moon)
  // 달력은 하늘 밝기를 모르므로 은하수 줄을 숨기지 않는다. 다시 보이는 날은 달력 응답이 함께 준다
  const milkyWay = milkyWayFact(night, calendar.milkyWayNextDate)
  const events = (night.events ?? []).map((event) => ({ id: event.id, ...eventFact(event) }))

  return (
    <div className="moon-cal">
      <p className="mc-basis">{placeName}에서 본 시각</p>
      <div className="mc-grid" role="group" aria-label="앞으로 6주의 달">
        <div className="mc-row mc-head" aria-hidden="true">
          {WEEKDAYS.map((day, index) => (
            <span key={day} data-weekday={index}>
              {day}
            </span>
          ))}
        </div>
        {calendarWeeks(nights).map((week, row) => (
          <div className="mc-row" key={row}>
            {week.map((cell, column) => {
              if (!cell) return <span key={column} className="mc-empty" />
              const [, month, day] = cell.date.split("-").map(Number)
              // 달이 바뀌는 날과 첫 칸에만 몇 월인지 적는다
              const label = day === 1 || cell.date === startDate ? `${month}/${day}` : String(day)
              const minutes = durationText(cell.moonlessMinutes)
              const names = (cell.events ?? []).map((event) => event.name)
              return (
                <button
                  key={cell.date}
                  type="button"
                  aria-pressed={cell.date === night.date}
                  aria-label={[
                    calendarNightName(cell.date, startDate),
                    moonPhaseName(cell.moon),
                    minutes ? `달 없이 ${minutes}` : "밤새 달이 떠 있어요",
                    ...names,
                  ].join(", ")}
                  data-today={cell.date === startDate ? "1" : undefined}
                  data-event={names.length > 0 ? "" : undefined}
                  onClick={() => onSelect(cell.date)}
                >
                  {names.length > 0 ? (
                    <span className="nt-event" aria-hidden="true">
                      <MeteorIcon />
                    </span>
                  ) : null}
                  <span className="mc-day">{label}</span>
                  <MoonPhase moon={cell.moon} brightness={0} up size={30} />
                  <NightStrip night={cell} frame={frame} />
                </button>
              )
            })}
          </div>
        ))}
      </div>

      <section className="mc-detail" aria-live="polite">
        <div className="mc-name">{calendarNightName(night.date, startDate)}</div>
        <strong className="mc-hours">
          {night.moonlessMinutes > 0 ? `달 없이 ${durationText(night.moonlessMinutes)}` : "밤새 달이 떠 있어요"}
        </strong>
        {spans.map((text) => (
          <div className="mc-span" key={text}>
            {text}
          </div>
        ))}
        <div className="mc-timeline" aria-hidden="true">
          <NightStrip night={night} frame={frame} />
          <div className="mc-ticks">
            {frameTicks(frame).map((tick) => (
              <span key={tick.at} style={{ left: `${tick.at * 100}%` }}>
                {tick.label}
              </span>
            ))}
          </div>
        </div>
        <div className="mc-moon">
          <MoonPhase moon={night.moon} brightness={0} up size={28} />
          <span>{[moonPhaseName(night.moon), moonTimes].filter(Boolean).join(" · ")}</span>
        </div>
        {events.map((event) => (
          <div className="mc-moon mc-event" key={event.id}>
            <MeteorIcon />
            <span>
              <a href={eventPath(event.id)}>{event.title}</a> · {event.detail}
            </span>
          </div>
        ))}
        {milkyWay ? (
          <div className="mc-moon">
            <MilkyWayIcon />
            <span>
              {milkyWay.title} · {milkyWay.detail}
            </span>
          </div>
        ) : null}
        {forecastDates.includes(night.date) ? (
          <button type="button" className="btn" onClick={() => onOpenNight(night.date)}>
            이날 밤 예보 보기
          </button>
        ) : null}
      </section>
    </div>
  )
}

/** 저녁부터 아침까지의 띠. 달이 떠 있는 동안은 옅은 달빛 색으로, 달 없이 어두운 동안은 푸른빛으로 칠한다 */
function NightStrip({ night, frame }: { night: MoonCalendarNight; frame: NightFrame }) {
  const { dark, moonless } = nightStrip(night, frame)
  const place = (part: { from: number; to: number }) => ({
    left: `${part.from * 100}%`,
    width: `${(part.to - part.from) * 100}%`,
  })
  return (
    <span className="mc-strip" aria-hidden="true">
      {dark ? <i className="mc-moonlit" style={place(dark)} /> : null}
      {moonless.map((part) => (
        <i key={part.from} className="mc-moonless" style={place(part)} />
      ))}
    </span>
  )
}
