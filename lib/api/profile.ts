/**
 * 회원의 프로필 API (백엔드 저장소 docs/API.md "회원의 프로필"). 로그인 없이 볼 수 있다.
 * 없거나 탈퇴한 회원, 후기를 한 번도 남기지 않은 회원은 404라서 `ProfileNotFound`로 알린다.
 */
import axios from 'axios';
import { apiClient } from './axios';
import { AuthRejected } from './auth';
import { unwrapProfile, type MemberProfile } from '@/lib/tonight/profile';

export class ProfileNotFound extends Error {
  constructor() {
    super('프로필이 없습니다');
    this.name = 'ProfileNotFound';
  }
}

export const profileApi = {
  async get(memberId: number, page = 0, signal?: AbortSignal): Promise<MemberProfile> {
    try {
      const response = await apiClient.get(`/api/v1/members/${memberId}/profile`, { params: { page }, signal });
      const profile = unwrapProfile(response.data);
      if (!profile) throw new AuthRejected(response.status, '');
      return profile;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) throw new ProfileNotFound();
      throw error;
    }
  },
};
