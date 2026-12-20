"use client"

import { ALERT_LEVEL_OPTIONS, ALERT_NOTICE_TEXT, alertLevelText, type AlertLevel } from "@/lib/tonight/alerts"
import { MAX_TRAVEL_OPTIONS, MIN_CLEAR_HOURS_RANGE, PREFER_BEFORE_OPTIONS, type Settings } from "@/lib/tonight/settings"
import type { PlaceAlert } from "@/lib/tonight/place-alerts"
import type { NightAlerts } from "@/lib/tonight/use-night-alerts"
import { BellIcon, BookIcon, CalendarIcon, ChevronIcon, FlaskIcon, MeteorIcon, PencilIcon, PinIcon, StarIcon, TelescopeIcon } from "./icons"
import { Sheet } from "./sheet"

interface SettingsSheetProps {
  settings: Settings
  /** 지금 쓰는 출발 위치를 적은 말. 머리의 버튼과 같은 문구다 */
  originText: string
  /** 출발 좌표가 정해졌는지. 없으면 이동 시간 한도가 적용되지 않는다 */
  hasOrigin: boolean
  onChange: (patch: Partial<Settings>) => void
  /** 좋은 밤 알림. 켜기는 로그인하지 않았으면 로그인 창을 먼저 띄운다(`onAlertsOn`) */
  alerts: Pick<NightAlerts, "phase" | "minLevel" | "busy" | "notice">
  onAlertsOn: () => void
  onAlertsOff: () => void
  onAlertLevel: (level: AlertLevel) => void
  /** 북마크한 곳마다 알림을 받는지. 알림을 켰을 때만 보여 준다 */
  placeAlerts: PlaceAlert[]
  onPlaceAlert: (bookmarkId: number, enabled: boolean) => void
  onOpenOrigin: () => void
  onOpenSources: () => void
  onOpenFirstGuide: () => void
  /** 의견 보내기. 로그인하지 않아도 연다 */
  onOpenFeedback: () => void
  onClose: () => void
}

/**
 * 설정. 질문에 답하는 방식으로 묻고, 답은 바로 추천에 반영된다. 추천, 알림, 고급의 세 묶음으로 나누고,
 * 안내 화면은 그 아래에 카드로, 약관은 맨 아래에 작게 둔다.
 * 출발 위치는 여기서 정하지 않고 따로 있는 화면(`origin-sheet.tsx`)으로 보낸다.
 */
export function SettingsSheet({
  settings,
  originText,
  hasOrigin,
  onChange,
  alerts,
  onAlertsOn,
  onAlertsOff,
  onAlertLevel,
  placeAlerts,
  onPlaceAlert,
  onOpenOrigin,
  onOpenSources,
  onOpenFirstGuide,
  onOpenFeedback,
  onClose,
}: SettingsSheetProps) {
  const alertsOn = alerts.phase === "on"
  return (
    <Sheet title="나에게 맞추기" onClose={onClose}>
      <section className="set-group" aria-labelledby="set-recommend">
        <h3 id="set-recommend" className="set-h">
          추천
        </h3>
        <div className="q">
          <div className="ql">몇 시까지 볼 수 있나요?</div>
          <div className="hint">이 시간 전에 맑은 곳을 먼저 추천해요.</div>
          <div className="seg" role="group" aria-label="몇 시까지 볼 수 있나요?">
            {PREFER_BEFORE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={settings.preferBefore === option.value}
                onClick={() => onChange({ preferBefore: option.value })}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="q">
          <div className="ql">얼마나 멀리 갈 수 있나요?</div>
          <div className="hint">
            출발 위치에서 차로 걸리는 시간이에요.{hasOrigin ? "" : " 출발 위치를 정해야 적용돼요."}{" "}
            <button type="button" className="linkish" onClick={onOpenOrigin}>
              {hasOrigin ? `${originText} · 바꾸기` : "출발 위치 정하기"}
            </button>
          </div>
          <div className="seg" role="group" aria-label="얼마나 멀리 갈 수 있나요?">
            {MAX_TRAVEL_OPTIONS.map((option) => (
              <button
                key={option.label}
                type="button"
                aria-pressed={settings.maxTravelMinutes === option.value}
                onClick={() => onChange({ maxTravelMinutes: option.value })}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="set-group" aria-labelledby="set-alerts">
        <h3 id="set-alerts" className="set-h">
          알림
        </h3>
        <div className="q">
          <div className="ql">별 보기 좋은 밤에 알려 드릴까요?</div>
          <div className="hint">북마크한 곳에 그런 밤이 오면 전날 저녁과 그날 오후에 알려 드려요.</div>
          <div className="seg" role="group" aria-label="좋은 밤 알림" aria-busy={alerts.busy}>
            <button type="button" aria-pressed={!alertsOn} disabled={alerts.busy} onClick={onAlertsOff}>
              끄기
            </button>
            <button type="button" aria-pressed={alertsOn} disabled={alerts.busy} onClick={onAlertsOn}>
              켜기
            </button>
          </div>
          {alerts.notice ? (
            <p className="hint alert-notice" role="status">
              {ALERT_NOTICE_TEXT[alerts.notice]}
            </p>
          ) : null}
        </div>
        {alertsOn ? (
          <div className="q">
            <div className="ql">어떤 밤을 알릴까요?</div>
            <div className="seg" role="group" aria-label="어떤 밤을 알릴까요?">
              {ALERT_LEVEL_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className="level-opt"
                  aria-pressed={alerts.minLevel === option.value}
                  onClick={() => onAlertLevel(option.value)}
                >
                  <span className="level-stars" aria-hidden="true">
                    {Array.from({ length: option.stars }, (_, index) => (
                      <StarIcon key={index} filled />
                    ))}
                  </span>
                  {alertLevelText(option.value, settings.minClearHours)}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {alertsOn && placeAlerts.length > 0 ? (
          <div className="q">
            <div className="ql">알림 받을 곳</div>
            <div className="place-alerts" role="group" aria-label="알림 받을 곳">
              {placeAlerts.map((place) => (
                <button
                  key={place.id}
                  type="button"
                  aria-pressed={place.enabled}
                  onClick={() => onPlaceAlert(place.id, !place.enabled)}
                >
                  <BellIcon filled={place.enabled} />
                  {place.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <details className="adv">
        <summary>고급</summary>
        <div className="ctrl">
          <label htmlFor="min-clear-hours">
            &quot;별 보기 아주 좋아요&quot;에 필요한 맑은 시간 <output>{settings.minClearHours}시간</output>
          </label>
          <input
            id="min-clear-hours"
            type="range"
            min={MIN_CLEAR_HOURS_RANGE.min}
            max={MIN_CLEAR_HOURS_RANGE.max}
            step={1}
            value={settings.minClearHours}
            onChange={(event) => onChange({ minClearHours: Number(event.target.value) })}
          />
        </div>
        <div className="q">
          <div className="ql">관측 점수</div>
          <div className="hint">같은 등급 안에서 순서를 정하는 숫자예요.</div>
          <div className="seg" role="group" aria-label="관측 점수">
            <button type="button" aria-pressed={!settings.showScore} onClick={() => onChange({ showScore: false })}>
              숨기기
            </button>
            <button type="button" aria-pressed={settings.showScore} onClick={() => onChange({ showScore: true })}>
              보기
            </button>
          </div>
        </div>
        <div className="q">
          <div className="ql">적색 화면</div>
          <div className="hint">어둠에 익은 눈이 덜 부셔요.</div>
          <div className="seg" role="group" aria-label="적색 화면">
            <button type="button" aria-pressed={!settings.redScreen} onClick={() => onChange({ redScreen: false })}>
              끄기
            </button>
            <button type="button" aria-pressed={settings.redScreen} onClick={() => onChange({ redScreen: true })}>
              켜기
            </button>
          </div>
        </div>
      </details>

      <nav className="set-links" aria-label="더 알아보기">
        <button type="button" className="set-link" onClick={onOpenFirstGuide}>
          <span className="set-link-icon" aria-hidden="true">
            <TelescopeIcon />
          </span>
          <span className="set-link-text">
            <strong>처음 별 보러 간다면</strong>
            <small>가기 전에 챙길 것과 도착해서 할 일</small>
          </span>
          <ChevronIcon />
        </button>
        <button type="button" className="set-link" onClick={onOpenSources}>
          <span className="set-link-icon" aria-hidden="true">
            <FlaskIcon />
          </span>
          <span className="set-link-text">
            <strong>추천 기준과 출처</strong>
            <small>등급을 매기는 기준과 그 근거</small>
          </span>
          <ChevronIcon />
        </button>
        {/* 아래 넷은 시트가 아니라 따로 있는 페이지라 링크로 둔다. 서버가 그리는 페이지라 검색 로봇도 같은 글을 읽는다 */}
        <a className="set-link" href="/spots">
          <span className="set-link-icon" aria-hidden="true">
            <PinIcon />
          </span>
          <span className="set-link-text">
            <strong>지역별 명소</strong>
            <small>관측지를 시도별로 모아 봐요</small>
          </span>
          <ChevronIcon />
        </a>
        <a className="set-link" href="/weekend">
          <span className="set-link-icon" aria-hidden="true">
            <CalendarIcon />
          </span>
          <span className="set-link-text">
            <strong>이번 주말</strong>
            <small>금요일과 토요일 밤에 갈 만한 곳</small>
          </span>
          <ChevronIcon />
        </a>
        <a className="set-link" href="/events">
          <span className="set-link-icon" aria-hidden="true">
            <MeteorIcon />
          </span>
          <span className="set-link-text">
            <strong>천문 현상</strong>
            <small>다가오는 유성우와 월식</small>
          </span>
          <ChevronIcon />
        </a>
        <a className="set-link" href="/guide">
          <span className="set-link-icon" aria-hidden="true">
            <BookIcon />
          </span>
          <span className="set-link-text">
            <strong>별 보기 안내</strong>
            <small>좋은 날 고르는 법과 별 사진 찍는 법</small>
          </span>
          <ChevronIcon />
        </a>
        <button type="button" className="set-link" onClick={onOpenFeedback}>
          <span className="set-link-icon" aria-hidden="true">
            <PencilIcon />
          </span>
          <span className="set-link-text">
            <strong>의견 보내기</strong>
            <small>틀린 예보, 명소 정보, 바라는 것</small>
          </span>
          <ChevronIcon />
        </button>
      </nav>

      <footer className="set-legal">
        <a href="/terms">이용약관</a>
        <a href="/privacy">개인정보처리방침</a>
      </footer>
    </Sheet>
  )
}
