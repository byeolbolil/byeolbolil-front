/**
 * 북마크 관련 API
 * 
 * OpenAPI 스펙 기반 타입 안전한 북마크 API 클라이언트
 */

import { api } from './client';
import type { paths } from '@/types/openapi';
import type { AxiosError } from 'axios';
import { reportEvent } from '@/lib/tonight/usage-events';

/**
 * 북마크 API 클라이언트
 */
export const bookmarksApi = {
  /**
   * 북마크 리스트 조회
   * 현재 로그인한 사용자의 북마크 리스트를 조회합니다.
   * 인증이 필요합니다.
   * 
   * @returns 북마크 목록
   */
  async getBookmarkList(): Promise<paths["/api/v1/bookmarks"]["get"]["responses"]["200"]["content"]["*/*"]> {
    try {
      const response = await api.get('/api/v1/bookmarks');

      // 응답이 배열인 경우 그대로 반환, 단일 객체인 경우 배열로 감싸기
      return Array.isArray(response) ? response : [response];
    } catch (error) {
      if (error instanceof Error) {
        console.error('[getBookmarkList] 에러:', error.message);
      } else if ((error as AxiosError).response) {
        const axiosError = error as AxiosError;
        console.error('[getBookmarkList] API 에러:', {
          status: axiosError.response?.status,
          data: axiosError.response?.data,
        });
      }
      throw error;
    }
  },

  /**
   * 북마크 추가
   * 새로운 북마크를 추가합니다.
   * 인증이 필요합니다.
   * 
   * @param data 북마크 추가 요청 데이터
   * @returns 추가된 북마크 정보
   */
  async addBookmark(data: paths["/api/v1/bookmarks"]["post"]["requestBody"]["content"]["application/json"]): Promise<paths["/api/v1/bookmarks"]["post"]["responses"]["200"]["content"]["*/*"]> {
    try {
      const response = await api.post('/api/v1/bookmarks', data);
      // 장소를 북마크한 방문을 센다(탭마다 한 번). 명소, 목록의 장소, 지도에서 고른 자리 모두 이 요청을 거친다
      reportEvent('SAVE');

      return response;
    } catch (error) {
      if (error instanceof Error) {
        console.error('[addBookmark] 에러:', error.message);
      } else if ((error as AxiosError).response) {
        const axiosError = error as AxiosError;
        console.error('[addBookmark] API 에러:', {
          status: axiosError.response?.status,
          data: axiosError.response?.data,
        });
      }
      throw error;
    }
  },

  /**
   * 북마크 수정
   * 북마크의 이름을 수정합니다.
   * 인증이 필요합니다.
   * 
   * @param bookmarkId 수정할 북마크 ID
   * @param data 북마크 수정 요청 데이터 (name만 수정 가능)
   * @returns 수정된 북마크 정보
   */
  async modifyBookmark(
    bookmarkId: number,
    data: { name: string; memo?: string }
  ): Promise<any> {
    try {
      // PATCH 메서드 사용
      const response = await api.patch(`/api/v1/bookmarks/${bookmarkId}` as keyof paths, data);

      return response;
    } catch (error) {
      if (error instanceof Error) {
        console.error('[modifyBookmark] 에러:', error.message);
      } else if ((error as AxiosError).response) {
        const axiosError = error as AxiosError;
        console.error('[modifyBookmark] API 에러:', {
          status: axiosError.response?.status,
          data: axiosError.response?.data,
        });
      }
      throw error;
    }
  },

  /**
   * 북마크한 곳의 좋은 밤 알림을 켜고 끈다(백엔드 저장소 docs/API.md 10장 "알림 켜고 끄기").
   * 공통 HTTP 클라이언트는 401을 정상 응답으로 넘기므로 본문의 success로 가린다.
   */
  async changeAlert(bookmarkId: number, enabled: boolean): Promise<void> {
    const response = await api.put(`/api/v1/bookmarks/${bookmarkId}/alert` as keyof paths, { enabled });
    if ((response as { success?: boolean } | null)?.success === false) {
      throw new Error((response as { message?: string }).message ?? 'changeAlert');
    }
  },

  /**
   * 북마크 삭제
   * 북마크를 삭제합니다.
   * 인증이 필요합니다.
   * 
   * @param bookmarkId 삭제할 북마크 ID
   */
  async deleteBookmark(bookmarkId: number): Promise<void> {
    try {
      await api.delete(`/api/v1/bookmarks/${bookmarkId}` as keyof paths);
    } catch (error) {
      if (error instanceof Error) {
        console.error('[deleteBookmark] 에러:', error.message);
      } else if ((error as AxiosError).response) {
        const axiosError = error as AxiosError;
        console.error('[deleteBookmark] API 에러:', {
          status: axiosError.response?.status,
          data: axiosError.response?.data,
        });
      }
      throw error;
    }
  },
};
