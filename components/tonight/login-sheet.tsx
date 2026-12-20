"use client"

import { useEffect, useState, type FormEvent } from "react"
import type { AxiosError } from "axios"
import { AuthRejected, authApi } from "@/lib/api/auth"
import { membersApi } from "@/lib/api/members"
import {
  NICKNAME_MAX,
  NICKNAME_POLICY_NOTE,
  NICKNAME_PROBLEM_TEXT,
  NICKNAME_TAKEN_TEXT,
  cleanNickname,
  nicknameProblem,
} from "@/lib/tonight/nickname"
import { socialProviders, type SocialProvider } from "@/lib/tonight/social-providers"
import { reportEvent } from "@/lib/tonight/usage-events"
import { useNicknameTaken } from "@/lib/tonight/use-nickname-taken"
import { Sheet } from "./sheet"

type Mode = "login" | "register" | "reset"
type Provider = SocialProvider

const PROVIDER_LABELS: Record<Provider, string> = {
  kakao: "카카오로 계속",
  naver: "네이버로 계속",
  google: "구글로 계속",
}

/** 각 회사의 버튼 지침에 있는 심벌. 글자 왼쪽에 둔다. 구글 "G"는 지침대로 네 가지 색을 그대로 쓴다 */
function ProviderLogo({ provider }: { provider: Provider }) {
  if (provider === "kakao") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 3c5.799 0 10.5 3.664 10.5 8.185 0 4.52-4.701 8.184-10.5 8.184a13.5 13.5 0 0 1-1.727-.11l-4.408 2.883c-.501.265-.678.236-.472-.413l.892-3.678c-2.88-1.46-4.785-3.99-4.785-6.866C1.5 6.665 6.201 3 12 3z" />
      </svg>
    )
  }
  if (provider === "naver") {
    return (
      <svg viewBox="-4 -4 32 32" fill="currentColor" aria-hidden="true">
        <path d="M16.273 12.845L7.376 0H0v24h7.726V11.156L16.624 24H24V0h-7.727v12.845z" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  )
}

/** 로그인 창에 보이는 소셜 로그인. 빌드할 때 정해진다(`lib/tonight/social-providers.ts`) */
const PROVIDERS = socialProviders(process.env.NEXT_PUBLIC_SOCIAL_PROVIDERS)

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// 서버와 같은 규칙: 8자 이상, 영문자, 숫자, 특수문자(!@#$%^&*)를 하나씩 이상 (백엔드 저장소 docs/API.md "회원가입")
const PASSWORD = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[!@#$%^&*]).{8,}$/

interface LoginSheetProps {
  /** 시트를 연 까닭. 저장하려다 연 것이면 로그인하면 바로 저장된다고, 알림을 켜려다 연 것이면 로그인해야 켤 수 있다고 한 줄 알린다 */
  reason?: "save" | "alerts" | "plan"
  onClose: () => void
  /** 이메일로 로그인하거나 가입을 마쳤을 때 */
  onDone: () => void
  /** 소셜 로그인으로 이 페이지를 떠나기 직전. 돌아와서 이어 갈 것을 남겨 둔다 */
  onLeave: () => void
}

/**
 * 보던 화면 위에 띄우는 로그인. 이메일 로그인과 가입은 이 안에서 끝난다. 카카오, 네이버, 구글은 그쪽 화면으로 갔다가
 * 돌아와야 해서 떠나기 전에 `onLeave`로 보던 것을 남긴다.
 */
export function LoginSheet({ reason, onClose, onDone, onLeave }: LoginSheetProps) {
  const [mode, setMode] = useState<Mode>("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [nickname, setNickname] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState(false)
  // 가입할 때 직접 체크해야 하는 약관 동의(백엔드 저장소 docs/API.md "회원가입"). 미리 체크해 두지 않는다
  const [agreed, setAgreed] = useState(false)
  // 이메일 인증(백엔드 저장소 docs/API.md "가입 인증 코드 받기"). 코드를 보낸 주소와 다시 받을 수 있는 시각을 둔다
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null)
  const [code, setCode] = useState("")
  const [sending, setSending] = useState(false)
  const [resendAt, setResendAt] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const emailKey = email.trim().toLowerCase()
  const codeSent = codeSentTo !== null && codeSentTo === emailKey
  const waitSeconds = Math.max(0, Math.ceil((resendAt - now) / 1000))

  useEffect(() => {
    reportEvent("LOGIN_OPEN")
  }, [])

  useEffect(() => {
    if (resendAt <= Date.now()) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [resendAt])

  // 닉네임은 닉네임 수정과 같은 규칙(백엔드 저장소 docs/API.md "닉네임 수정")을 보고, 다른 회원이 쓰는지도 미리 본다
  const nicknameIssue = mode === "register" ? nicknameProblem(nickname) : null
  const nicknameTaken = useNicknameTaken(nickname, mode !== "register")
  const nicknameError =
    mode !== "register"
      ? null
      : nicknameIssue && (nicknameIssue !== "short" || tried)
        ? NICKNAME_PROBLEM_TEXT[nicknameIssue]
        : nicknameTaken
          ? NICKNAME_TAKEN_TEXT
          : null

  const switchMode = (next: Mode) => {
    setMode(next)
    setError(null)
    setTried(false)
    // 가입 코드와 재설정 코드는 서버에서 따로 다룬다. 받은 코드를 다른 쪽으로 들고 가지 않는다
    setCodeSentTo(null)
    setCode("")
    setResendAt(0)
  }

  const validate = (): string | null => {
    if (!EMAIL.test(email.trim())) return "이메일 주소를 확인해 주세요."
    if (mode === "login") return password ? null : "비밀번호를 입력해 주세요."
    if (!codeSent) return mode === "reset" ? "이메일로 재설정 코드를 받아 주세요." : "이메일로 인증 코드를 받아 주세요."
    if (!/^\d{6}$/.test(code.trim())) return "메일로 받은 인증 코드 여섯 자리를 입력해 주세요."
    if (!PASSWORD.test(password)) return "비밀번호는 8자 이상, 영문자와 숫자, 특수문자(!@#$%^&*)를 섞어 주세요."
    return null
  }

  const sendCode = async () => {
    if (sending || waitSeconds > 0) return
    if (!EMAIL.test(email.trim())) {
      setError("이메일 주소를 확인해 주세요.")
      return
    }
    setSending(true)
    setError(null)
    try {
      if (mode === "reset") await authApi.sendPasswordResetCode(email.trim())
      else await authApi.sendEmailCode(email.trim())
      setCodeSentTo(emailKey)
      setCode("")
      // 서버는 같은 이메일로 1분에 한 번만 보낸다
      setResendAt(Date.now() + 60_000)
      setNow(Date.now())
    } catch (caught) {
      setError(codeMessageOf(caught))
    } finally {
      setSending(false)
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setTried(true)
    const invalid = validate()
    if (invalid) {
      setError(invalid)
      return
    }
    // 닉네임 사유는 입력란 아래에 적혀 있다
    if (mode === "register" && (nicknameIssue || nicknameTaken)) {
      setError(null)
      return
    }
    if (mode === "register" && !agreed) {
      setError("약관 동의 칸을 눌러 주세요.")
      return
    }
    setBusy(true)
    setError(null)
    try {
      if (mode === "login") {
        await authApi.login({ email: email.trim(), password })
      } else if (mode === "reset") {
        await authApi.resetPassword(email.trim(), code.trim(), password)
        // 바꾼 비밀번호로 바로 로그인한다
        await authApi.login({ email: email.trim(), password })
      } else {
        const name = cleanNickname(nickname)
        // 회원가입의 409는 이메일과 닉네임 두 가지라서 닉네임은 먼저 물어 가린다
        if (!(await membersApi.isNicknameAvailable(name))) {
          setError(NICKNAME_TAKEN_TEXT)
          return
        }
        await authApi.register({
          email: email.trim(),
          password,
          nickname: name,
          emailCode: code.trim(),
          agreedToTerms: true,
        })
        reportEvent("SIGNUP_DONE")
      }
      await membersApi.getMe()
      onDone()
    } catch (caught) {
      setError(messageOf(caught, mode))
    } finally {
      setBusy(false)
    }
  }

  const leaveFor = (provider: Provider) => {
    onLeave()
    const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"
    window.location.href = `${baseUrl}/oauth2/authorization/${provider}`
  }

  return (
    <Sheet title={mode === "login" ? "로그인" : mode === "reset" ? "비밀번호 찾기" : "가입하기"} onClose={onClose}>
      <div className="login">
        {reason === "save" ? <p className="login-why">로그인하면 바로 북마크돼요</p> : null}
        {reason === "alerts" ? <p className="login-why">로그인하면 북마크한 곳의 좋은 밤을 알려 드려요</p> : null}
        {reason === "plan" ? <p className="login-why">계획을 세우려면 로그인이 필요해요</p> : null}
        {PROVIDERS.length > 0 ? (
          <>
            <div className="login-social">
              {PROVIDERS.map((provider) => (
                <button key={provider} type="button" className="btn" data-provider={provider} onClick={() => leaveFor(provider)}>
                  <ProviderLogo provider={provider} />
                  <span>{PROVIDER_LABELS[provider]}</span>
                </button>
              ))}
            </div>
            {/* 소셜 로그인은 처음 누르면 곧 가입이라 체크 칸 대신 고지로 동의를 받는다(백엔드 저장소 docs/decisions.md 2026-11-28) */}
            <p className="login-terms">
              소셜 계정으로 처음 계속하면 만 14세 이상이고 <a href="/terms">이용약관</a>과{" "}
              <a href="/privacy">개인정보처리방침</a>에 동의하는 것으로 봐요.
            </p>
            <div className="login-or">또는 이메일</div>
          </>
        ) : null}
        <form className="login-form" onSubmit={submit} noValidate>
          <input
            className="text-input"
            type="email"
            autoComplete="email"
            placeholder="이메일"
            aria-label="이메일"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          {mode !== "login" ? (
            <div className="code-row">
              {codeSent ? (
                <input
                  className="text-input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="인증 코드 6자리"
                  aria-label="인증 코드"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
                />
              ) : null}
              <button type="button" className="btn" disabled={sending || waitSeconds > 0} onClick={() => void sendCode()}>
                {sending
                  ? "보내는 중"
                  : waitSeconds > 0
                    ? `다시 받기 ${waitSeconds}초`
                    : codeSent
                      ? "다시 받기"
                      : mode === "reset"
                        ? "재설정 코드 받기"
                        : "인증 코드 받기"}
              </button>
            </div>
          ) : null}
          {mode === "reset" && codeSent ? <p className="field-note">가입한 이메일이면 코드가 가요. 메일함을 확인해 주세요.</p> : null}
          <input
            className="text-input"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            placeholder={mode === "reset" ? "새 비밀번호" : "비밀번호"}
            aria-label={mode === "reset" ? "새 비밀번호" : "비밀번호"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {mode === "register" ? (
            <>
              <input
                className="text-input"
                autoComplete="nickname"
                placeholder="닉네임"
                aria-label="닉네임"
                maxLength={NICKNAME_MAX + 8}
                aria-invalid={nicknameError ? true : undefined}
                value={nickname}
                onChange={(event) => setNickname(event.target.value)}
              />
              {nicknameError ? (
                <p className="field-error register-nickname-error" role="alert">
                  {nicknameError}
                </p>
              ) : null}
              <p className="field-note">{NICKNAME_POLICY_NOTE}</p>
              <label className="login-agree">
                <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
                만 14세 이상이고 이용약관과 개인정보처리방침에 동의해요
              </label>
            </>
          ) : null}
          {error ? (
            <p className="login-error" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? "잠시만요" : mode === "login" ? "로그인" : mode === "reset" ? "비밀번호 바꾸기" : "가입하기"}
          </button>
        </form>
        <div className="login-links">
          <button type="button" className="linkish" onClick={() => switchMode(mode === "login" ? "register" : "login")}>
            {mode === "login" ? "처음이면 가입하기" : "이미 계정이 있으면 로그인"}
          </button>
          {mode === "login" ? (
            <button type="button" className="linkish" onClick={() => switchMode("reset")}>
              비밀번호를 잊었어요
            </button>
          ) : null}
        </div>
      </div>
    </Sheet>
  )
}

/** 서버의 상태 코드로 사유를 고른다. message 문자열에는 조건을 걸지 않는다(백엔드 저장소 docs/API.md "오류를 구분하는 법") */
function messageOf(error: unknown, mode: Mode): string {
  const status = error instanceof AuthRejected ? error.status : (error as AxiosError).response?.status
  if (status === undefined) return "서버에 연결하지 못했어요. 잠시 뒤에 다시 시도해 주세요."
  if (mode === "login" && status === 401) return "이메일이나 비밀번호가 맞지 않아요."
  if (mode === "login" && status === 429) return "여러 번 틀려서 15분 동안 로그인할 수 없어요. 비밀번호를 잊었다면 찾아 주세요."
  if (mode === "reset" && status === 400) return "재설정 코드가 맞지 않거나 시간이 지났어요. 다시 확인하거나 새로 받아 주세요."
  if (mode === "register" && status === 409) return "이미 가입한 이메일이에요."
  // 닉네임과 비밀번호는 보내기 전에 걸러 두므로 가입의 400은 대개 인증 코드다
  if (mode === "register" && status === 400) return "인증 코드가 맞지 않거나 시간이 지났어요. 다시 확인하거나 새로 받아 주세요."
  if (status === 400) return "입력한 내용을 확인해 주세요."
  return "잠시 뒤에 다시 시도해 주세요."
}

/** 인증 코드를 보내지 못한 까닭. 상태 코드로만 가린다 */
function codeMessageOf(error: unknown): string {
  const status = error instanceof AuthRejected ? error.status : (error as AxiosError).response?.status
  if (status === undefined) return "서버에 연결하지 못했어요. 잠시 뒤에 다시 시도해 주세요."
  if (status === 409) return "이미 가입한 이메일이에요."
  if (status === 429) return "인증 코드를 너무 자주 받았어요. 잠시 뒤에 다시 받아 주세요."
  if (status === 400) return "이메일 주소를 확인해 주세요."
  return "인증 메일을 보내지 못했어요. 잠시 뒤에 다시 시도해 주세요."
}
