/**
 * 계획과 피드백 API(백엔드 저장소 docs/API.md "계획", "의견 보내기"). 이 기능의 요청은 모두 여기에 둔다.
 *
 * 계획은 로그인이 필요하고 "의견 보내기"(`POST /feedback`)는 로그인 없이도 된다. 공통 HTTP 클라이언트가 토큰을 붙이고
 * 만료되면 다시 받는다. 클라이언트는 401을 정상 응답으로 넘기므로 본문의 success로 가린다.
 */
import axios from 'axios';
import { apiClient } from './axios';
import { unwrapPlan, unwrapPlanDetail, unwrapPlanList, type Plan, type PlanDetail, type PlanFeedback, type PlanList, type PlanOrigin } from '@/lib/tonight/plans';
import type { FeedbackCategory } from '@/lib/tonight/plan-feedback';
import { generalFeedbackBody } from '@/lib/tonight/plan-feedback';

const PLANS = '/api/v1/plans';

/** 계획 요청이 실패했다. `status`는 HTTP 상태이고 서버에 닿지 못했으면 0이다 */
export class PlanRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'PlanRequestError';
  }
}

type Body = { success?: boolean; status?: number; message?: string };

async function call<T>(request: () => Promise<{ status: number; data: unknown }>, read: (data: unknown) => T): Promise<T> {
  let response: { status: number; data: unknown };
  try {
    response = await request();
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const body = error.response?.data as Body | undefined;
      throw new PlanRequestError(error.response?.status ?? 0, body?.message ?? error.message);
    }
    throw new PlanRequestError(0, error instanceof Error ? error.message : '요청이 실패했습니다.');
  }
  const body = response.data as Body | undefined;
  if (response.status === 401 || body?.success === false) {
    throw new PlanRequestError(body?.status ?? response.status, body?.message ?? '');
  }
  try {
    return read(response.data);
  } catch (error) {
    throw new PlanRequestError(0, error instanceof Error ? error.message : '응답을 읽지 못했습니다.');
  }
}

const nothing = () => undefined;

/** 계획할 곳. 명소는 명소 ID만, 그 밖의 곳은 좌표와 이름이다(`planPlaceBody`) */
export type PlanPlaceBody = Record<string, unknown>;

export interface CreatePlanBody {
  date: string;
  place: PlanPlaceBody;
  origin?: PlanOrigin;
}

export interface PlanChange {
  date?: string;
  place?: PlanPlaceBody;
  origin?: PlanOrigin;
}

export const plansApi = {
  list(): Promise<PlanList> {
    return call(() => apiClient.get(PLANS), unwrapPlanList);
  },

  get(id: number): Promise<PlanDetail> {
    return call(() => apiClient.get(`${PLANS}/${id}`), unwrapPlanDetail);
  },

  create({ date, place, origin }: CreatePlanBody): Promise<Plan> {
    return call(() => apiClient.post(PLANS, { date, ...place, ...(origin ? { origin } : {}) }), unwrapPlan);
  },

  change(id: number, { date, place, origin }: PlanChange): Promise<Plan> {
    return call(() => apiClient.patch(`${PLANS}/${id}`, { ...(date ? { date } : {}), ...(place ?? {}), ...(origin ? { origin } : {}) }), unwrapPlan);
  },

  remove(id: number): Promise<void> {
    return call(() => apiClient.delete(`${PLANS}/${id}`), nothing);
  },

  feedback(id: number, feedback: PlanFeedback): Promise<void> {
    return call(() => apiClient.post(`${PLANS}/${id}/feedback`, feedback), nothing);
  },

  skipFeedback(id: number): Promise<void> {
    return call(() => apiClient.post(`${PLANS}/${id}/feedback/skip`), nothing);
  },

  /** 메뉴의 "의견 보내기". 로그인하지 않아도 된다 */
  sendFeedback(category: FeedbackCategory, comment: string, path: string | null): Promise<void> {
    return call(() => apiClient.post('/api/v1/feedback', generalFeedbackBody(category, comment, path)), nothing);
  },
};
