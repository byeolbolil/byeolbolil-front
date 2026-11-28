/**
 * 장비 묶음 API (백엔드 저장소 docs/API.md "장비 묶음"). 로그인이 필요하다.
 * 공통 HTTP 클라이언트는 401을 정상 응답으로 넘기므로 본문의 success로 가린다.
 */
import type { AxiosError } from 'axios';
import { apiClient } from './axios';
import { MediaFailed } from './media';
import type { Gear, GearSet } from '@/lib/tonight/media';

type Body<T> = { success?: boolean; status?: number; message?: string; data?: T };

function failed(error: unknown): never {
  if (error instanceof MediaFailed) throw error;
  const response = (error as AxiosError<Body<unknown>>)?.response;
  throw new MediaFailed(response?.status ?? 0, response?.data?.message ?? '');
}

function unwrap<T>(body: Body<T> | undefined, status: number): T {
  if (body?.success === false || body?.data === undefined) {
    throw new MediaFailed(body?.status ?? status, body?.message ?? '');
  }
  return body.data;
}

const BASE = '/api/v1/members/me/gear-sets';

export const gearApi = {
  async list(): Promise<GearSet[]> {
    try {
      const response = await apiClient.get(BASE);
      return unwrap(response.data as Body<GearSet[]>, response.status);
    } catch (error) {
      failed(error);
    }
  },

  async create(gear: Gear): Promise<GearSet> {
    try {
      const response = await apiClient.post(BASE, gear);
      return unwrap(response.data as Body<GearSet>, response.status);
    } catch (error) {
      failed(error);
    }
  },

  async update(gearSetId: number, gear: Gear): Promise<GearSet> {
    try {
      const response = await apiClient.put(`${BASE}/${gearSetId}`, gear);
      return unwrap(response.data as Body<GearSet>, response.status);
    } catch (error) {
      failed(error);
    }
  },

  async remove(gearSetId: number): Promise<void> {
    try {
      const response = await apiClient.delete(`${BASE}/${gearSetId}`);
      const body = response.data as Body<unknown>;
      if (body?.success === false) throw new MediaFailed(body.status ?? response.status, body.message ?? '');
    } catch (error) {
      failed(error);
    }
  },
};
