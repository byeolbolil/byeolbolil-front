"use client"

import type { ReactNode } from "react"
import { DARKER_RADII, darkerDistanceText, darkerName, darkerSiteText, roadviewUrl, routeUrl } from "@/lib/tonight/darker"
import { joinParts } from "@/lib/tonight/place"
import { skyName, skyRankText } from "@/lib/tonight/sky"
import type { DarkerState } from "@/lib/tonight/use-darker"
import { CloseIcon, ExternalIcon, FlaskIcon } from "./icons"

interface DarkerPanelProps {
  state: DarkerState
  /** 기준 자리의 이름 */
  originName: string
  /** 찾는 범위(km) */
  radiusKm: number
  onRadius: (radiusKm: number) => void
  /** 고른 곳이 몇 번째인지. 고르지 않았으면 null */
  selected: number | null
  onSelect: (index: number) => void
  onRetry: () => void
  /** 찾기 모드를 나간다 */
  onClose: () => void
  /** 고른 곳의 줄에 링크와 나란히 놓는 버튼(이번 주 보기, 북마크). `darker-act`로 글자 버튼 모양을 낸다 */
  actions: ReactNode
}

/**
 * 지도의 더 어두운 곳 찾기 모드에서 지도 위에 얹는 카드. 기준 자리보다 어두운 곳을 가까운 순서로 놓고, 아래로 갈수록 멀고 어둡다.
 * 줄의 번호는 지도의 표식과 같다. 줄을 누르면 지도가 그 자리로 가고, 그 줄에 로드뷰와 길찾기, 이번 주 보기가 펼쳐진다.
 */
export function DarkerPanel({ state, originName, radiusKm, onRadius, selected, onSelect, onRetry, onClose, actions }: DarkerPanelProps) {
  return (
    <div className="peek pickcard finder" role="region" aria-label="더 어두운 곳">
      <div className="nm">
        <FlaskIcon />
        더 어두운 곳
      </div>
      <div className="sb">{originName}에서 가까운 순서</div>
      <div className="darker-radius" role="group" aria-label="찾는 범위">
        {DARKER_RADII.map((km) => (
          <button key={km} type="button" aria-pressed={km === radiusKm} onClick={() => onRadius(km)}>
            {km}km
          </button>
        ))}
      </div>
      {state.status === "loading" ? (
        <p className="calm small" role="status">
          더 어두운 곳을 찾는 중이에요
        </p>
      ) : state.status === "error" ? (
        <div className="darker-fail">
          <p className="calm small">더 어두운 곳을 찾지 못했어요. 잠시 뒤에 다시 시도해 주세요.</p>
          <button type="button" className="btn" onClick={onRetry}>
            다시 찾기
          </button>
        </div>
      ) : state.places.length === 0 ? (
        <p className="calm small">{radiusKm}km 안에는 여기보다 뚜렷하게 어두운 곳이 없어요.</p>
      ) : (
        <>
          <ol className="darker-list">
            {state.places.map((place, index) => {
              const on = index === selected
              return (
                <li key={`${place.lat},${place.lon}`} className="darker-row" data-on={on}>
                  <button type="button" className="darker-go" aria-expanded={on} onClick={() => onSelect(index)}>
                    <span className="darker-sky">{skyName(place.skyClass)}</span>
                    <span className="darker-meta">{joinParts([darkerDistanceText(place), darkerSiteText(place)])}</span>
                  </button>
                  {on ? (
                    <div className="darker-more">
                      {place.skyRank ? <span className="rank">{skyRankText(place.skyRank)}</span> : null}
                      <a href={roadviewUrl(place)} target="_blank" rel="noopener noreferrer">
                        로드뷰
                        <ExternalIcon />
                      </a>
                      <a href={routeUrl(darkerName(place), place)} target="_blank" rel="noopener noreferrer">
                        길찾기
                        <ExternalIcon />
                      </a>
                      {actions}
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ol>
          <p className="sheet-note">실험 기능이에요. 지도 자료로 찾은 자리라, 차를 댈 수 있는지는 로드뷰로 확인해 주세요.</p>
        </>
      )}
      <button type="button" className="x-btn" aria-label="더 어두운 곳 찾기 닫기" onClick={onClose}>
        <CloseIcon />
      </button>
    </div>
  )
}
