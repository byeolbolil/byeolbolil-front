/**
 * 관측 후기 API (백엔드 저장소 docs/API.md "관측 후기").
 * 남기기와 지우기는 로그인이 필요하고, 조회는 로그인 없이 되지만 로그인했으면 내 후기가 함께 온다.
 * 공통 HTTP 클라이언트는 401을 정상 응답으로 넘기므로 본문의 success로 가린다.
 */
import { apiClient } from './axios';
import { AuthRejected } from './auth';
import type { AxiosError } from 'axios';
import {
  unwrapNearby,
  unwrapRecent,
  unwrapReports,
  type NearbyReports,
  type PlacedReport,
  type RecentReports,
  type ReportCondition,
  type ReportOutcome,
  type SpotReport,
  type SpotReports,
} from '@/lib/tonight/reports';
import { unwrapReportMap, type ReportMap } from '@/lib/tonight/report-map';
import { unwrapPhotoSummary, type PhotoSummary } from '@/lib/tonight/photo-summary';

type Body<T> = { success?: boolean; status?: number; message?: string; data?: T };

function rejected(body: Body<unknown> | undefined, status: number): never {
  throw new AuthRejected(body?.status ?? status, body?.message ?? '');
}

/** 4xx와 5xx는 공통 클라이언트가 던진다. 서버가 준 상태와 문구를 담아 다시 던진다 */
function thrown(error: unknown): never {
  if (error instanceof AuthRejected) throw error;
  const response = (error as AxiosError<Body<unknown>>)?.response;
  if (!response) throw error;
  throw new AuthRejected(response.data?.status ?? response.status, response.data?.message ?? '');
}

/** 좌표 후기를 남기거나 고칠 때 보내는 것. 위치와 공개 여부는 좌표 후기에만 보낸다 */
export interface PlacedReportBody {
  outcome: ReportOutcome;
  conditions: ReportCondition[];
  text?: string;
  locationPublic?: boolean;
  latitude?: number;
  longitude?: number;
}

/** 근처 후기의 중심. 명소를 주면 그 명소의 후기를 따로 받는다 */
export type NearbyCenter = { spotId: number; radiusKm?: number } | { lat: number; lon: number; radiusKm?: number };

export const reportsApi = {
  /** 명소의 후기. 후기를 받지 않는 곳(체험 시설)이면 400으로 실패한다 */
  async list(spotId: number, signal?: AbortSignal): Promise<SpotReports> {
    const response = await apiClient.get(`/api/v1/spots/${spotId}/reports`, { signal });
    const reports = unwrapReports(response.data);
    if (!reports) rejected(response.data as Body<unknown>, response.status);
    return reports;
  },

  /** 그 밤의 후기를 남긴다. 이미 남겼으면 고쳐 쓴다. 글을 빼면 글이 지워지고, 붙은 사진은 그대로다 */
  async save(
    spotId: number,
    nightDate: string,
    report: { outcome: ReportOutcome; conditions: ReportCondition[]; text?: string },
  ): Promise<SpotReport> {
    const response = await apiClient.put(`/api/v1/spots/${spotId}/reports/${nightDate}`, report);
    const body = response.data as Body<SpotReport>;
    if (body?.success === false || !body?.data?.reportId) rejected(body, response.status);
    return body.data as SpotReport;
  },

  async remove(spotId: number, nightDate: string): Promise<void> {
    const response = await apiClient.delete(`/api/v1/spots/${spotId}/reports/${nightDate}`);
    const body = response.data as Body<unknown>;
    if (body?.success === false) rejected(body, response.status);
  },

  /** 좌표에 후기를 남긴다. 같은 밤 1km 안에 남긴 내 좌표 후기가 있으면 서버가 그것을 고쳐 쓴다 */
  async create(report: PlacedReportBody & { latitude: number; longitude: number; nightDate: string }): Promise<PlacedReport> {
    try {
      const response = await apiClient.post('/api/v1/reports', report);
      const body = response.data as Body<PlacedReport>;
      if (body?.success === false || !body?.data?.reportId) rejected(body, response.status);
      return body.data as PlacedReport;
    } catch (error) {
      thrown(error);
    }
  },

  /** 후기 하나. 명소 바로 옆의 내 좌표 후기를 고치려고 통째로 받는다. 내 후기에는 위치를 밝히지 않았어도 좌표가 온다 */
  async get(reportId: number, signal?: AbortSignal): Promise<PlacedReport> {
    try {
      const response = await apiClient.get(`/api/v1/reports/${reportId}`, { signal });
      const body = response.data as Body<PlacedReport>;
      if (body?.success === false || !body?.data?.reportId) rejected(body, response.status);
      return body.data as PlacedReport;
    } catch (error) {
      thrown(error);
    }
  },

  /** 후기 ID로 고친다. 명소 후기에는 위치와 공개 여부를 보내지 않는다 */
  async update(reportId: number, report: PlacedReportBody): Promise<PlacedReport> {
    try {
      const response = await apiClient.put(`/api/v1/reports/${reportId}`, report);
      const body = response.data as Body<PlacedReport>;
      if (body?.success === false || !body?.data?.reportId) rejected(body, response.status);
      return body.data as PlacedReport;
    } catch (error) {
      thrown(error);
    }
  },

  async removeById(reportId: number): Promise<void> {
    try {
      const response = await apiClient.delete(`/api/v1/reports/${reportId}`);
      const body = response.data as Body<unknown>;
      if (body?.success === false) rejected(body, response.status);
    } catch (error) {
      thrown(error);
    }
  },

  /** 근처 후기. 명소로 물으면 그 명소의 후기는 `here`에 따로 온다 */
  async nearby(center: NearbyCenter, page = 0, signal?: AbortSignal): Promise<NearbyReports> {
    const params: Record<string, number> = { page };
    if ('spotId' in center) params.spotId = center.spotId;
    else {
      params.lat = Number(center.lat.toFixed(5));
      params.lon = Number(center.lon.toFixed(5));
    }
    if (center.radiusKm !== undefined) params.radiusKm = center.radiusKm;
    const response = await apiClient.get('/api/v1/reports/nearby', { params, signal });
    const data = unwrapNearby(response.data);
    if (!data) rejected(response.data as Body<unknown>, response.status);
    return data;
  },

  /** 전국의 최근 후기. 처음 남긴 시각이 늦은 것부터 한 쪽에 20개다 */
  async recent(page = 0, signal?: AbortSignal): Promise<RecentReports> {
    const response = await apiClient.get('/api/v1/reports/recent', { params: { page }, signal });
    const data = unwrapRecent(response.data);
    if (!data) rejected(response.data as Body<unknown>, response.status);
    return data;
  },

  /** 명소들의 공개 사진 수와 최근 사진. 사진이 없는 명소는 빠진다. 한 번에 50곳까지 */
  async photoSummary(spotIds: number[], signal?: AbortSignal): Promise<PhotoSummary[]> {
    const response = await apiClient.get('/api/v1/reports/photos/summary', { params: { spotIds: spotIds.join(',') }, signal });
    const data = unwrapPhotoSummary(response.data);
    if (!data) rejected(response.data as Body<unknown>, response.status);
    return data;
  },

  /** 지도의 후기 레이어. 후기가 있는 자리와 수 */
  async map(signal?: AbortSignal): Promise<ReportMap> {
    const response = await apiClient.get('/api/v1/reports/map', { signal });
    const data = unwrapReportMap(response.data);
    if (!data) rejected(response.data as Body<unknown>, response.status);
    return data;
  },
};
