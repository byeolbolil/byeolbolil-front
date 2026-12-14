"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { alertsApi } from "@/lib/api/alerts"
import { bookmarksApi } from "@/lib/api/bookmarks"
import { alertCriteriaDiffer, alertSettingsBody, type AlertLevel, type AlertNotice } from "./alerts"
import { pushEnvironment, subscribeThisDevice, thisDeviceSubscription } from "./push"
import type { Settings } from "./settings"
import { reportEvent } from "./usage-events"

/** 화면 설정을 바꾸고 이만큼 멈추면 알림 설정에도 보낸다. 칸을 여러 번 눌러도 한 번만 보낸다 */
const SYNC_DELAY_MS = 800

export interface NightAlerts {
  /** `unknown`은 아직 서버에 묻는 중이거나 로그인하지 않았다 */
  phase: "unknown" | "off" | "on"
  minLevel: AlertLevel
  busy: boolean
  notice: AlertNotice | null
  /** 켜졌으면 true. 켜지 못했으면 그 사정이 `notice`에 남는다 */
  enable: () => Promise<boolean>
  disable: () => Promise<void>
  changeLevel: (level: AlertLevel) => Promise<void>
}

/**
 * 이 기기의 좋은 밤 알림. 켜져 있다는 것은 서버 설정이 켜져 있고 이 기기가 구독돼 있다는 뜻이다.
 * 켜는 순서는 북마크 확인, 홈 화면 추가가 필요한 환경인지 확인, 권한 묻기, 구독 등록, 설정 저장이다. 권한은 켜기를 눌렀을 때만 묻는다.
 * 켜 둔 동안 화면 설정의 맑은 시간 기준과 선호 시각이 바뀌면 알림 설정에도 보낸다.
 */
export function useNightAlerts(
  isAuthenticated: boolean,
  settings: Pick<Settings, "minClearHours" | "preferBefore">,
  ready: boolean,
): NightAlerts {
  const [phase, setPhase] = useState<NightAlerts["phase"]>("unknown")
  const [minLevel, setMinLevel] = useState<AlertLevel>("GOOD")
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<AlertNotice | null>(null)
  const saved = useRef<{ minClearHours: number; preferBefore: string } | null>(null)
  const criteria = useRef(settings)
  criteria.current = settings

  useEffect(() => {
    if (!isAuthenticated || !ready) {
      setPhase("unknown")
      setNotice(null)
      saved.current = null
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const server = await alertsApi.settings()
        const device = server.enabled ? await thisDeviceSubscription() : null
        if (cancelled) return
        setMinLevel(server.minLevel)
        saved.current = { minClearHours: server.minClearHours, preferBefore: server.preferBefore }
        setPhase(server.enabled && device ? "on" : "off")
      } catch {
        if (!cancelled) setPhase("off")
      }
    })()
    return () => {
      cancelled = true
    }
  }, [isAuthenticated, ready])

  // 켜 둔 동안 화면 설정이 바뀌면 알림 설정의 기준도 바꾼다. 서버가 화면과 같은 기준으로 등급을 매기게 한다
  useEffect(() => {
    if (phase !== "on" || !saved.current || !alertCriteriaDiffer(saved.current, settings)) return
    const timer = window.setTimeout(() => {
      alertsApi
        .save(alertSettingsBody(criteria.current, true, minLevel))
        .then((next) => {
          saved.current = { minClearHours: next.minClearHours, preferBefore: next.preferBefore }
        })
        .catch(() => {
          // 다음에 설정을 바꾸거나 다시 열 때 또 맞춘다
        })
    }, SYNC_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [phase, minLevel, settings.minClearHours, settings.preferBefore, settings])

  const enable = useCallback(async (): Promise<boolean> => {
    setNotice(null)
    setBusy(true)
    try {
      const places = await bookmarksApi.getBookmarkList().catch(() => null)
      if (places && places.length === 0) {
        setNotice("no-places")
        return false
      }
      const environment = pushEnvironment()
      if (environment !== "ready") {
        setNotice(environment)
        return false
      }
      const key = await alertsApi.publicKey()
      const result = await subscribeThisDevice(key)
      if (result.kind !== "ok") {
        setNotice(result.kind)
        return false
      }
      await alertsApi.register(result.subscription)
      const next = await alertsApi.save(alertSettingsBody(criteria.current, true, minLevel))
      saved.current = { minClearHours: next.minClearHours, preferBefore: next.preferBefore }
      setPhase("on")
      reportEvent("ALERT_ON")
      return true
    } catch {
      setNotice("failed")
      return false
    } finally {
      setBusy(false)
    }
  }, [minLevel])

  const disable = useCallback(async () => {
    setNotice(null)
    setBusy(true)
    try {
      await alertsApi.save(alertSettingsBody(criteria.current, false, minLevel))
      setPhase("off")
    } catch {
      setNotice("failed")
    } finally {
      setBusy(false)
    }
  }, [minLevel])

  const changeLevel = useCallback(
    async (level: AlertLevel) => {
      setMinLevel(level)
      if (phase !== "on") return
      try {
        await alertsApi.save(alertSettingsBody(criteria.current, true, level))
      } catch {
        setNotice("failed")
      }
    },
    [phase],
  )

  return { phase, minLevel, busy, notice, enable, disable, changeLevel }
}
