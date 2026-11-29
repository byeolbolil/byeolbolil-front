"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ProfileNotFound, profileApi } from "@/lib/api/profile"
import { appendReports, type MemberProfile } from "./profile"

type Loaded = { profile: MemberProfile; loadingMore: boolean; moreFailed: boolean }
type Settled = ({ status: "ready" } & Loaded) | { status: "notFound" } | { status: "failed" }

export type MemberProfileState =
  | { status: "loading" }
  | ({ status: "ready"; more: () => void } & Loaded)
  /** 없거나 탈퇴한 회원이다 */
  | { status: "notFound" }
  | { status: "failed" }

/** 회원의 프로필. `more`는 다음 쪽의 후기를 목록 끝에 붙인다. 다른 회원으로 넘어가면 앞 회원의 것을 내놓지 않는다 */
export function useMemberProfile(memberId: number): MemberProfileState {
  const [state, setState] = useState<{ memberId: number; value: Settled } | null>(null)
  const latest = useRef(state)
  latest.current = state
  const abort = useRef<AbortController | null>(null)

  useEffect(() => {
    const own = new AbortController()
    abort.current = own
    profileApi
      .get(memberId, 0, own.signal)
      .then((profile) => setState({ memberId, value: { status: "ready", profile, loadingMore: false, moreFailed: false } }))
      .catch((error: unknown) => {
        if (own.signal.aborted) return
        setState({ memberId, value: { status: error instanceof ProfileNotFound ? "notFound" : "failed" } })
      })
    return () => own.abort()
  }, [memberId])

  const more = useCallback(() => {
    const now = latest.current
    const signal = abort.current?.signal
    if (!now || now.memberId !== memberId || now.value.status !== "ready") return
    const { profile, loadingMore } = now.value
    if (loadingMore || !profile.hasNext) return
    setState({ memberId, value: { status: "ready", profile, loadingMore: true, moreFailed: false } })
    profileApi
      .get(memberId, profile.page + 1, signal)
      .then((next) =>
        setState({
          memberId,
          value: {
            status: "ready",
            profile: { ...profile, page: next.page, hasNext: next.hasNext, reports: appendReports(profile.reports, next.reports) },
            loadingMore: false,
            moreFailed: false,
          },
        }),
      )
      .catch(() => {
        if (signal?.aborted) return
        setState({ memberId, value: { status: "ready", profile, loadingMore: false, moreFailed: true } })
      })
  }, [memberId])

  const current = state?.memberId === memberId ? state.value : null
  if (!current) return { status: "loading" }
  if (current.status === "ready") return { ...current, more }
  return current
}
