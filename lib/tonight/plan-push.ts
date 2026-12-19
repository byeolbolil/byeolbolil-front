/**
 * 계획의 알림(예보가 바뀌었을 때, 전날 저녁과 그날 오후, 다녀온 다음 날)을 받을 기기 등록. 좋은 밤 알림과 같은 구독을 쓴다
 * (`push.ts`). 계획을 세울 때 알림 권한을 아직 정하지 않았으면 한 번 묻는다.
 */
import { alertsApi } from "@/lib/api/alerts"
import { pushEnvironment, subscribeThisDevice } from "./push"

/**
 * 알림 권한을 묻는다. 누른 바로 그때 불러야 브라우저가 창을 막지 않으므로 기다리지 않고 바로 부른다.
 * 이 기기에서 알림을 받을 수 없으면 null이다.
 */
export function askPushPermission(): Promise<NotificationPermission> | null {
  if (pushEnvironment() !== "ready") return null
  if (Notification.permission !== "default") return Promise.resolve(Notification.permission)
  try {
    return Notification.requestPermission()
  } catch {
    return null
  }
}

/** 권한이 있으면 이 기기를 구독하고 서버에 등록한다. 등록했으면 true */
export async function registerPlanPush(): Promise<boolean> {
  if (pushEnvironment() !== "ready" || Notification.permission !== "granted") return false
  const key = await alertsApi.publicKey()
  const result = await subscribeThisDevice(key)
  if (result.kind !== "ok") return false
  await alertsApi.register(result.subscription)
  return true
}
