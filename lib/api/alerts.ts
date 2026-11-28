/**
 * 푸시 구독과 좋은 밤 알림 설정 API (백엔드 저장소 docs/API.md "좋은 밤 알림").
 * 공개키는 로그인 없이 받고 나머지는 로그인이 필요하다. 공통 HTTP 클라이언트는 401을 정상 응답으로 넘기므로 본문의 success로 가린다.
 */
import { apiClient } from './axios';
import { AuthRejected } from './auth';
import { unwrapAlertSettings, type AlertSettings, type AlertSettingsBody } from '@/lib/tonight/alerts';
import type { DeviceSubscription } from '@/lib/tonight/push';

type Body<T> = { success?: boolean; status?: number; message?: string; data?: T };

function rejected(body: Body<unknown> | undefined, status: number): never {
  throw new AuthRejected(body?.status ?? status, body?.message ?? '');
}

export const alertsApi = {
  async publicKey(): Promise<string> {
    const response = await apiClient.get('/api/v1/push/key');
    const body = response.data as Body<{ publicKey?: string }>;
    if (body?.success === false || !body?.data?.publicKey) rejected(body, response.status);
    return body.data.publicKey;
  },

  async register(subscription: DeviceSubscription): Promise<void> {
    const response = await apiClient.put('/api/v1/push/subscriptions', subscription);
    const body = response.data as Body<unknown>;
    if (body?.success === false) rejected(body, response.status);
  },

  async unregister(endpoint: string): Promise<void> {
    const response = await apiClient.delete('/api/v1/push/subscriptions', { data: { endpoint } });
    const body = response.data as Body<unknown>;
    if (body?.success === false) rejected(body, response.status);
  },

  async settings(): Promise<AlertSettings> {
    const response = await apiClient.get('/api/v1/alerts/settings');
    const settings = unwrapAlertSettings(response.data);
    if (!settings) rejected(response.data as Body<unknown>, response.status);
    return settings;
  },

  async save(next: AlertSettingsBody): Promise<AlertSettings> {
    const response = await apiClient.put('/api/v1/alerts/settings', next);
    const settings = unwrapAlertSettings(response.data);
    if (!settings) rejected(response.data as Body<unknown>, response.status);
    return settings;
  },
};
