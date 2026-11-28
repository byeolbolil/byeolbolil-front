/**
 * 관측 후기 API (백엔드 저장소 docs/API.md "관측 후기").
 * 남기기와 지우기는 로그인이 필요하고, 조회는 로그인 없이 되지만 로그인했으면 내 후기가 함께 온다.
 * 공통 HTTP 클라이언트는 401을 정상 응답으로 넘기므로 본문의 success로 가린다.
 */
import { apiClient } from './axios';
import { AuthRejected } from './auth';
import { unwrapReports, type ReportCondition, type ReportOutcome, type SpotReport, type SpotReports } from '@/lib/tonight/reports';

type Body<T> = { success?: boolean; status?: number; message?: string; data?: T };

function rejected(body: Body<unknown> | undefined, status: number): never {
  throw new AuthRejected(body?.status ?? status, body?.message ?? '');
}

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
};
