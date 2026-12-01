import { describe, expect, it } from "vitest"
import { alertCriteriaDiffer, alertLevelText, alertSettingsBody, unwrapAlertSettings } from "./alerts"
import { base64UrlToBytes, pushEnvironmentOf, toDeviceSubscription } from "./push"

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1"
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36"
const browser = { hasServiceWorker: true, hasPushManager: true, hasNotification: true }

describe("alertSettingsBody", () => {
  it("화면 설정의 기준을 그대로 싣는다", () => {
    expect(alertSettingsBody({ minClearHours: 4, preferBefore: "00:00" }, true, "STRONG")).toEqual({
      enabled: true,
      minLevel: "STRONG",
      minClearHours: 4,
      preferBefore: "00:00",
    })
  })

  it("밤새는 밤 추천 쿼리와 같은 11:59로 보낸다", () => {
    expect(alertSettingsBody({ minClearHours: 3, preferBefore: "all" }, false, "GOOD").preferBefore).toBe("11:59")
  })
})

describe("alertCriteriaDiffer", () => {
  it("서버에 저장한 기준과 화면 설정이 같으면 다시 보내지 않는다", () => {
    expect(alertCriteriaDiffer({ minClearHours: 3, preferBefore: "02:00" }, { minClearHours: 3, preferBefore: "02:00" })).toBe(false)
    expect(alertCriteriaDiffer({ minClearHours: 3, preferBefore: "11:59" }, { minClearHours: 3, preferBefore: "all" })).toBe(false)
  })

  it("어느 하나라도 다르면 다시 보낸다", () => {
    expect(alertCriteriaDiffer({ minClearHours: 3, preferBefore: "02:00" }, { minClearHours: 5, preferBefore: "02:00" })).toBe(true)
    expect(alertCriteriaDiffer({ minClearHours: 3, preferBefore: "02:00" }, { minClearHours: 3, preferBefore: "01:00" })).toBe(true)
  })
})

describe("unwrapAlertSettings", () => {
  it("응답의 data를 읽고 모르는 기준 등급은 GOOD으로 본다", () => {
    expect(
      unwrapAlertSettings({ success: true, data: { enabled: true, minLevel: "WHAT", minClearHours: 4, preferBefore: "23:00", devices: 2 } }),
    ).toEqual({ enabled: true, minLevel: "GOOD", minClearHours: 4, preferBefore: "23:00", devices: 2 })
  })

  it("enabled가 없으면 알림 설정이 아니다", () => {
    expect(unwrapAlertSettings({ success: false, status: 401 })).toBeNull()
  })
})

describe("pushEnvironmentOf", () => {
  it("아이폰 사파리 탭에서는 홈 화면에 추가해야 한다", () => {
    expect(
      pushEnvironmentOf({ userAgent: IPHONE, platform: "iPhone", maxTouchPoints: 5, standalone: false, ...browser, hasPushManager: false }),
    ).toBe("install")
  })

  it("홈 화면에 추가해 연 아이폰은 켤 수 있다", () => {
    expect(pushEnvironmentOf({ userAgent: IPHONE, platform: "iPhone", maxTouchPoints: 5, standalone: true, ...browser })).toBe("ready")
  })

  it("맥처럼 보이는 아이패드도 터치로 가린다", () => {
    expect(
      pushEnvironmentOf({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", maxTouchPoints: 5, standalone: false, ...browser }),
    ).toBe("install")
    expect(
      pushEnvironmentOf({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", maxTouchPoints: 0, standalone: false, ...browser }),
    ).toBe("ready")
  })

  it("안드로이드 크롬은 바로 켤 수 있고, PushManager가 없으면 받을 수 없다", () => {
    expect(pushEnvironmentOf({ userAgent: ANDROID, platform: "Linux armv8l", maxTouchPoints: 5, standalone: false, ...browser })).toBe("ready")
    expect(
      pushEnvironmentOf({ userAgent: ANDROID, platform: "Linux armv8l", maxTouchPoints: 5, standalone: false, ...browser, hasPushManager: false }),
    ).toBe("unsupported")
  })
})

describe("base64UrlToBytes", () => {
  it("패딩 없는 base64url을 바이트로 바꾼다", () => {
    expect(Array.from(base64UrlToBytes("BTBZMqHH6r4Tts7J_aSIgg"))).toEqual([
      0x05, 0x30, 0x59, 0x32, 0xa1, 0xc7, 0xea, 0xbe, 0x13, 0xb6, 0xce, 0xc9, 0xfd, 0xa4, 0x88, 0x82,
    ])
  })
})

describe("toDeviceSubscription", () => {
  it("expirationTime은 버리고 키가 빠진 구독은 받지 않는다", () => {
    expect(toDeviceSubscription({ endpoint: "https://fcm.googleapis.com/x", expirationTime: null, keys: { p256dh: "p", auth: "a" } })).toEqual({
      endpoint: "https://fcm.googleapis.com/x",
      keys: { p256dh: "p", auth: "a" },
    })
    expect(toDeviceSubscription({ endpoint: "https://fcm.googleapis.com/x", keys: { p256dh: "p" } })).toBeNull()
  })
})

describe("alertLevelText", () => {
  it("몇 시간 맑으면 알리는지로 적는다", () => {
    expect(alertLevelText("GOOD", 3)).toBe("2시간 이상 맑으면")
    expect(alertLevelText("STRONG", 3)).toBe("3시간 이상 맑은 밤만")
  })

  it("아주 좋은 밤의 기준은 설정의 맑은 시간을 따른다", () => {
    expect(alertLevelText("STRONG", 5)).toBe("5시간 이상 맑은 밤만")
    expect(alertLevelText("GOOD", 5)).toBe("2시간 이상 맑으면")
  })

  it("설정이 2시간보다 짧으면 좋은 밤도 그만큼만 맑으면 된다", () => {
    expect(alertLevelText("GOOD", 1)).toBe("1시간 이상 맑으면")
    expect(alertLevelText("GOOD", 2)).toBe("2시간 이상 맑으면")
  })
})
