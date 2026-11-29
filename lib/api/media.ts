/**
 * 후기 사진과 영상 API (백엔드 저장소 docs/API.md "사진과 영상 붙이기", "신고").
 * 서버는 파일을 받지 않는다. 업로드 주소를 받아 저장소(R2)에 바로 올리고, 다 올린 뒤 완료를 알린다.
 * 공통 HTTP 클라이언트는 401을 정상 응답으로 넘기므로 본문의 success로 가린다.
 */
import type { AxiosError } from 'axios';
import { apiClient } from './axios';
import { AuthRejected } from './auth';
import type { FlagReason, MediaKind, ReportMedia, ShotInfo } from '@/lib/tonight/media';

type Body<T> = { success?: boolean; status?: number; message?: string; data?: T };

export interface MediaUpload {
  mediaId: number;
  uploadUrl: string;
  contentType: string;
  thumbUploadUrl: string;
  expiresAt: string;
}

export interface UploadRequest {
  kind: MediaKind;
  contentType: string;
  size: number;
  thumbSize: number;
  width: number;
  height: number;
  durationSeconds?: number;
  shot?: Partial<ShotInfo>;
  gearSetId?: number;
}

/** 실패한 까닭. 서버가 준 문구가 있으면 그대로 보여 준다 */
export class MediaFailed extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = 'MediaFailed';
  }
}

function failed(error: unknown): never {
  if (error instanceof MediaFailed || error instanceof AuthRejected) throw error;
  const response = (error as AxiosError<Body<unknown>>)?.response;
  throw new MediaFailed(response?.status ?? 0, response?.data?.message ?? '');
}

function unwrap<T>(body: Body<T> | undefined, status: number): T {
  if (body?.success === false || body?.data === undefined) {
    throw new MediaFailed(body?.status ?? status, body?.message ?? '');
  }
  return body.data;
}

/** 촬영 정보에서 비어 있는 칸을 뺀다. 서버는 모르는 칸을 빼고 보내기를 바란다 */
function compactShot(shot: ShotInfo | null): Partial<ShotInfo> | undefined {
  if (!shot) return undefined;
  const entries = Object.entries(shot).filter(([, value]) => value !== null);
  return entries.length ? (Object.fromEntries(entries) as Partial<ShotInfo>) : undefined;
}

/** 사진을 붙일 후기. 명소 후기는 명소와 밤으로, 좌표 후기는 후기 ID로 가리킨다 */
export type MediaTarget = { spotId: number; nightDate: string } | { reportId: number };

function uploadPath(target: MediaTarget): string {
  return 'reportId' in target
    ? `/api/v1/reports/${target.reportId}/media`
    : `/api/v1/spots/${target.spotId}/reports/${target.nightDate}/media`;
}

export const mediaApi = {
  async createUpload(target: MediaTarget, request: UploadRequest): Promise<MediaUpload> {
    try {
      const response = await apiClient.post(uploadPath(target), request);
      return unwrap(response.data as Body<MediaUpload>, response.status);
    } catch (error) {
      failed(error);
    }
  },

  /**
   * 저장소에 바로 올린다. 서명에 형식과 크기가 들어 있어 Content-Type 하나만 붙인다. 로그인 쿠키는 보내지 않는다.
   * 올라간 정도를 알 수 있게 XHR로 보낸다. `onProgress`는 0에서 1 사이의 값을 받는다
   */
  put(url: string, blob: Blob, contentType: string, onProgress?: (fraction: number) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', url);
      xhr.setRequestHeader('Content-Type', contentType);
      if (onProgress) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) onProgress(Math.min(1, event.loaded / event.total));
        };
      }
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.(1);
          resolve();
        } else reject(new MediaFailed(xhr.status, ''));
      };
      xhr.onerror = () => reject(new MediaFailed(0, ''));
      xhr.onabort = () => reject(new MediaFailed(0, ''));
      xhr.send(blob);
    });
  },

  async complete(mediaId: number): Promise<ReportMedia> {
    try {
      const response = await apiClient.post(`/api/v1/media/${mediaId}/complete`);
      return unwrap(response.data as Body<ReportMedia>, response.status);
    } catch (error) {
      failed(error);
    }
  },

  async remove(mediaId: number): Promise<void> {
    try {
      const response = await apiClient.delete(`/api/v1/media/${mediaId}`);
      const body = response.data as Body<unknown>;
      if (body?.success === false) throw new MediaFailed(body.status ?? response.status, body.message ?? '');
    } catch (error) {
      failed(error);
    }
  },

  async flag(mediaId: number, reason: FlagReason): Promise<void> {
    try {
      const response = await apiClient.post(`/api/v1/media/${mediaId}/flags`, { reason });
      const body = response.data as Body<unknown>;
      if (body?.success === false) throw new MediaFailed(body.status ?? response.status, body.message ?? '');
    } catch (error) {
      failed(error);
    }
  },

  /**
   * 준비한 파일 하나를 후기에 붙인다. 주소를 받고, 두 파일을 올리고, 완료를 알린다.
   * 중간에 실패하면 받은 자리를 지워 후기의 세 칸을 비워 둔다.
   * `onProgress`는 두 파일을 합친 크기로 올라간 정도(0~1)를 받는다. 완료를 알리기 전에 1이 된다
   */
  async attach(
    target: MediaTarget,
    file: {
      kind: MediaKind;
      main: Blob;
      contentType: string;
      thumb: Blob;
      width: number;
      height: number;
      durationSeconds: number | null;
      shot: ShotInfo | null;
    },
    gearSetId: number | null,
    onProgress?: (fraction: number) => void,
  ): Promise<ReportMedia> {
    const upload = await mediaApi.createUpload(target, {
      kind: file.kind,
      contentType: file.contentType,
      size: file.main.size,
      thumbSize: file.thumb.size,
      width: file.width,
      height: file.height,
      ...(file.durationSeconds !== null ? { durationSeconds: file.durationSeconds } : {}),
      ...(compactShot(file.shot) ? { shot: compactShot(file.shot) } : {}),
      ...(gearSetId !== null ? { gearSetId } : {}),
    });
    try {
      const total = file.main.size + file.thumb.size || 1;
      await mediaApi.put(upload.uploadUrl, file.main, upload.contentType, (part) => onProgress?.((part * file.main.size) / total));
      await mediaApi.put(upload.thumbUploadUrl, file.thumb, 'image/jpeg', (part) =>
        onProgress?.((file.main.size + part * file.thumb.size) / total),
      );
      return await mediaApi.complete(upload.mediaId);
    } catch (error) {
      await mediaApi.remove(upload.mediaId).catch(() => {});
      throw error;
    }
  },
};
