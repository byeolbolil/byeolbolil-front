"use client"

import { useId, useRef, useState, type KeyboardEvent } from "react"
import { coordinateLabel, coordinateQuery } from "@/lib/tonight/coordinate-input"
import { cleanQuery, MAX_QUERY_LENGTH, providersOf, type FoundPlace } from "@/lib/tonight/geocode"
import { choiceKey, type SearchChoice } from "@/lib/tonight/recent-places"
import type { Coordinates } from "@/lib/tonight/settings"
import { usePlaceSearch } from "@/lib/tonight/use-place-search"
import { useRecentPlaces } from "@/lib/tonight/use-recent-places"
import { CloseIcon, SearchIcon } from "./icons"

interface PlaceSearchProps {
  /** 입력창의 이름. 화면 낭독기가 읽는다 */
  label: string
  placeholder: string
  onSelect: (place: FoundPlace) => void
  /**
   * 좌표를 적어 고른 자리. 주면 좌표 입력을 받아 맨 위에 그 자리를 보여 주고, 결과마다 좌표를 적는다.
   * 지도의 검색창이 쓴다
   */
  onSelectPoint?: (position: Coordinates) => void
  /** 입력이 비었을 때 최근에 고른 곳을 보여 주고, 고를 때마다 기록한다 */
  recent?: boolean
  /** 찾은 곳이 없을 때 덧붙이는 안내 */
  emptyHint?: string
  className?: string
}

/**
 * 지명 검색창. 입력이 멈추면 찾고, 결과를 눌러 고른다. 화살표와 Enter로도 고를 수 있다.
 */
export function PlaceSearch({ label, placeholder, onSelect, onSelectPoint, recent = false, emptyHint, className }: PlaceSearchProps) {
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()
  const history = useRecentPlaces()
  /** 지원 범위 안의 좌표로 읽히는 입력. 좌표면 지명으로 찾지 않는다 */
  const point = onSelectPoint ? coordinateQuery(query) : null
  const search = usePlaceSearch(point ? "" : query)
  const { places } = search
  const showRecent = recent && query.trim() === "" && history.list.length > 0
  const choices: SearchChoice[] = showRecent
    ? history.list
    : [...(point ? [{ kind: "point" as const, ...point }] : []), ...places.map((place) => ({ kind: "place" as const, place }))]
  const typed = cleanQuery(query) !== null
  const showList = open && (typed || showRecent)
  const activeIndex = Math.min(active, choices.length - 1)
  const providers = providersOf(choices.flatMap((choice) => (choice.kind === "place" ? [choice.place] : [])))

  const choose = (choice: SearchChoice) => {
    if (choice.kind === "point") onSelectPoint?.({ lat: choice.lat, lon: choice.lon })
    else onSelect(choice.place)
    if (recent) history.add(choice)
    setQuery("")
    setOpen(false)
    inputRef.current?.blur()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // 한글을 조합하는 중의 Enter는 글자를 확정하는 것이지 고르는 것이 아니다
    if (event.nativeEvent.isComposing) return
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (choices.length === 0) return
      event.preventDefault()
      setOpen(true)
      const step = event.key === "ArrowDown" ? 1 : -1
      setActive((activeIndex + step + choices.length) % choices.length)
    } else if (event.key === "Enter") {
      const choice = choices[activeIndex]
      if (showList && choice) {
        event.preventDefault()
        choose(choice)
      }
    } else if (event.key === "Delete" && event.shiftKey && showList && showRecent && choices[activeIndex]) {
      // 브라우저의 자동 완성처럼 Shift+Delete로 고른 기록을 지운다
      event.preventDefault()
      history.remove(choices[activeIndex])
    } else if (event.key === "Escape" && (open || query)) {
      // 시트 안에서 쓸 때 Esc 한 번에 시트까지 닫히지 않게 한다
      event.stopPropagation()
      event.nativeEvent.stopImmediatePropagation()
      if (showList) setOpen(false)
      else setQuery("")
    }
  }

  let note: string | null = null
  if (showRecent || point) note = null
  else if (search.status === "error") note = "지금은 검색할 수 없어요. 잠시 뒤에 다시 시도해 주세요."
  else if (search.status === "loading" && places.length === 0) note = "찾는 중이에요"
  else if (search.status === "done" && places.length === 0) note = `찾은 곳이 없어요.${emptyHint ? ` ${emptyHint}` : ""}`

  // 결과가 온 곳을 적는다. 지명으로 찾는 중인데 아직 결과가 없을 때는 늘 묻는 OpenStreetMap을 적어 둔다.
  // 좌표만 보일 때는 받아 온 지명이 없어 적지 않는다
  const showCredit = providers.length > 0 || (!showRecent && !point)
  const credit = showCredit ? (
    <>
      {providers.includes("KAKAO") ? <span>장소 검색 카카오</span> : null}
      {providers.includes("OSM") || providers.length === 0 ? (
        <span>
          지명 ©{" "}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
            OpenStreetMap
          </a>{" "}
          contributors
        </span>
      ) : null}
    </>
  ) : null

  return (
    <div
      className={`psearch${className ? ` ${className}` : ""}`}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <div className="psearch-box">
        <SearchIcon />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-label={label}
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && choices[activeIndex] ? `${listId}-${activeIndex}` : undefined}
          value={query}
          maxLength={MAX_QUERY_LENGTH}
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="search"
          onChange={(event) => {
            setQuery(event.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        {query ? (
          <button
            type="button"
            className="psearch-clear"
            aria-label="검색어 지우기"
            onClick={() => {
              setQuery("")
              inputRef.current?.focus()
            }}
          >
            <CloseIcon />
          </button>
        ) : null}
      </div>
      {showList ? (
        <div className="psearch-drop">
          <ul id={listId} role="listbox" aria-label={showRecent ? `${label} 기록` : `${label} 결과`}>
            {choices.map((choice, index) => {
              const name = choice.kind === "place" ? choice.place.name : coordinateLabel(choice)
              const address = choice.kind === "place" ? choice.place.address : ""
              // 좌표는 숫자 중간에서 줄이 바뀌지 않게 한 덩어리로 둔다
              const coords = choice.kind === "place" && onSelectPoint ? <i>{coordinateLabel(choice.place)}</i> : null
              return (
                <li
                  key={choiceKey(choice)}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  // 누르는 순간 입력창이 초점을 잃어 목록이 먼저 닫히지 않게 한다
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(choice)}
                  onMouseEnter={() => setActive(index)}
                >
                  <div className="psearch-text">
                    <b>{name}</b>
                    {address || coords ? (
                      <span>
                        {address}
                        {address && coords ? " · " : null}
                        {coords}
                      </span>
                    ) : null}
                  </div>
                  {showRecent ? (
                    <button
                      type="button"
                      className="psearch-forget"
                      tabIndex={-1}
                      aria-label={`${name} 기록 지우기`}
                      onClick={(event) => {
                        event.stopPropagation()
                        history.remove(choice)
                      }}
                    >
                      <CloseIcon />
                    </button>
                  ) : null}
                </li>
              )
            })}
          </ul>
          {note ? (
            <p className="psearch-note" role="status">
              {note}
            </p>
          ) : null}
          {credit || showRecent ? (
            <div className="psearch-credit">
              {credit ? <p>{credit}</p> : null}
              {showRecent ? (
                <button
                  type="button"
                  className="psearch-clear-all"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={history.clear}
                >
                  기록 지우기
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
