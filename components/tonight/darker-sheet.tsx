"use client"

import { darkerDistanceText, darkerName, darkerSiteText, roadviewUrl, routeUrl, type DarkerPlace } from "@/lib/tonight/darker"
import { joinParts } from "@/lib/tonight/place"
import { skyName, skyRankText } from "@/lib/tonight/sky"
import type { DarkerState } from "@/lib/tonight/use-darker"
import { ExternalIcon } from "./icons"
import { Sheet } from "./sheet"

interface DarkerSheetProps {
  state: DarkerState
  /** 찾은 곳을 지도에서 고른다 */
  onPick: (place: DarkerPlace) => void
  onRetry: () => void
  onClose: () => void
}

/**
 * 고른 자리보다 어두운 가까운 곳의 목록. 가까운 곳부터 놓이고 아래로 갈수록 멀고 어둡다.
 * 줄을 누르면 지도가 그 자리로 가서 하늘 밝기와 이번 주를 볼 수 있고, 로드뷰와 길찾기는 카카오맵으로 연다.
 */
export function DarkerSheet({ state, onPick, onRetry, onClose }: DarkerSheetProps) {
  return (
    <Sheet title="더 어두운 곳" onClose={onClose}>
      <div className="darker">
        <p className="sheet-note">
          실험 기능이에요. 지도 자료로 찾은 자리라, 차를 댈 수 있는지와 하늘이 트였는지는 로드뷰로 확인해 주세요.
        </p>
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
          <p className="calm small">차로 2시간 안에는 여기보다 뚜렷하게 어두운 곳이 없어요.</p>
        ) : (
          <ol className="darker-list">
            {state.places.map((place) => {
              const name = darkerName(place)
              return (
                <li key={`${place.lat},${place.lon}`} className="darker-row">
                  <button type="button" className="darker-go" onClick={() => onPick(place)}>
                    <span className="darker-sky">
                      <b>{skyName(place.skyClass)}</b>
                      {place.skyRank ? <span className="rank">{skyRankText(place.skyRank)}</span> : null}
                    </span>
                    <span className="darker-meta">{joinParts([darkerDistanceText(place), darkerSiteText(place)])}</span>
                  </button>
                  <span className="darker-links">
                    <a href={roadviewUrl(place)} target="_blank" rel="noopener noreferrer">
                      로드뷰
                      <ExternalIcon />
                    </a>
                    <a href={routeUrl(name, place)} target="_blank" rel="noopener noreferrer">
                      길찾기
                      <ExternalIcon />
                    </a>
                  </span>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </Sheet>
  )
}
