import { File, UploadType } from 'expo-file-system';

import {
  ApiError,
  api,
  apiErrorFromResponse,
  getApiBaseUrl,
  MOCKS_ENABLED,
  refreshAccessToken,
  toApiError,
  unwrap,
} from '@/api';
import { useSessionStore } from '@/features/auth';

import type { LeaveDocument } from '../types';

export interface UploadInput {
  uri: string;
  mimeType: string;
  sizeBytes: number;
}

export interface UploadOptions {
  /** 0..1 while the bytes go out. */
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

const EXPIRY_MARGIN_MS = 30_000;
const DOCUMENTS_PATH = '/api/v1/me/documents';

/** A valid access token, refreshed first when it is about to expire. */
export async function accessToken(): Promise<string> {
  const { accessToken: token, accessTokenExpiresAt } = useSessionStore.getState();
  const valid = token && accessTokenExpiresAt && accessTokenExpiresAt - Date.now() > EXPIRY_MARGIN_MS;
  if (valid) return token;
  const fresh = await refreshAccessToken();
  if (!fresh) throw new ApiError({ kind: 'http', status: 401, code: 'AUTH_TOKEN_EXPIRED' });
  return fresh;
}

function parseBody(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    // Not JSON (a proxy page): the status alone classifies the error.
    return null;
  }
}

async function uploadOnce(input: UploadInput, token: string, options: UploadOptions) {
  const base = getApiBaseUrl();
  if (!base) throw new ApiError({ kind: 'config' });
  const task = new File(input.uri).createUploadTask(`${base}${DOCUMENTS_PATH}?category=MEDICAL_CERTIFICATE`, {
    httpMethod: 'POST',
    uploadType: UploadType.MULTIPART,
    fieldName: 'file',
    mimeType: input.mimeType,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    onProgress: ({ bytesSent, totalBytes }) => {
      if (totalBytes > 0) options.onProgress?.(Math.min(1, bytesSent / totalBytes));
    },
    signal: options.signal,
  });
  try {
    return await task.uploadAsync();
  } catch (error) {
    throw toApiError(error);
  } finally {
    task.release();
  }
}

/**
 * Dev mocks can't see a native multipart upload: send the file's metadata through the API client so
 * the mock handler answers (size and type checks included).
 */
async function uploadThroughMocks(input: UploadInput, options: UploadOptions): Promise<LeaveDocument> {
  options.onProgress?.(0.1);
  const document = await unwrap(
    api.POST(DOCUMENTS_PATH, {
      params: { query: { category: 'MEDICAL_CERTIFICATE' } },
      body: { file: '' },
      bodySerializer: () => JSON.stringify({ sizeBytes: input.sizeBytes, contentType: input.mimeType }),
      signal: options.signal,
    }),
  );
  options.onProgress?.(1);
  return document;
}

/**
 * `POST /me/documents` (multipart, field `file`) with upload progress. Refreshes the access token once
 * on 401 AUTH_TOKEN_EXPIRED. Throws ApiError; never logs the file name or content.
 */
export async function uploadCertificate(
  input: UploadInput,
  options: UploadOptions = {},
): Promise<LeaveDocument> {
  if (MOCKS_ENABLED) return uploadThroughMocks(input, options);
  let result = await uploadOnce(input, await accessToken(), options);
  if (result.status === 401) {
    const problem = apiErrorFromResponse(result.status, parseBody(result.body));
    if (problem.code === 'AUTH_TOKEN_EXPIRED') {
      const fresh = await refreshAccessToken();
      if (fresh) result = await uploadOnce(input, fresh, options);
    }
  }
  if (result.status < 200 || result.status >= 300) {
    throw apiErrorFromResponse(result.status, parseBody(result.body));
  }
  return parseBody(result.body) as LeaveDocument;
}

/** `POST /me/leave-requests/{id}/documents`. */
export async function attachCertificate(leaveRequestId: string, documentId: string) {
  return unwrap(
    api.POST('/api/v1/me/leave-requests/{leaveRequestId}/documents', {
      params: { path: { leaveRequestId } },
      body: { documentId },
    }),
  );
}
