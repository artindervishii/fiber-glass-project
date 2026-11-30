import { Directory, File, Paths } from 'expo-file-system';

import { ApiError, getApiBaseUrl, MOCKS_ENABLED, toApiError } from '@/api';

import type { LeaveDocument } from '../types';
import { safeFileName } from './fileRules';
import { accessToken } from './uploader';

/**
 * Opens one of the employee's own documents with the system viewer (`GET /documents/{id}/content`,
 * audited by the server). The copy lives in the cache only while needed: it is removed when the
 * request screen closes and on sign-out.
 */
const VIEW_DIRECTORY = 'viewed-documents';

function viewDirectory(): Directory {
  return new Directory(Paths.cache, VIEW_DIRECTORY);
}

export async function openDocument(document: LeaveDocument): Promise<void> {
  const base = getApiBaseUrl();
  if (MOCKS_ENABLED || !base) throw new ApiError({ kind: 'http', status: 501, code: 'NOT_IMPLEMENTED' });
  const directory = viewDirectory();
  directory.create({ intermediates: true, idempotent: true });
  const extension = document.contentType === 'application/pdf' ? 'pdf' : 'jpg';
  const target = new File(directory, safeFileName(document.fileName, extension));
  try {
    const file = await File.downloadFileAsync(`${base}/api/v1/documents/${document.id}/content`, target, {
      headers: { Authorization: `Bearer ${await accessToken()}` },
      idempotent: true,
    });
    await file.preview({ mimeType: document.contentType });
  } catch (error) {
    throw toApiError(error);
  }
}

/** Deletes every viewed copy. */
export function clearViewedDocuments(): void {
  try {
    const directory = viewDirectory();
    if (directory.exists) directory.delete();
  } catch (error) {
    console.warn('Clearing viewed documents failed', error instanceof Error ? error.name : 'unknown');
  }
}

/** Opens a file that is still on this device (a queued or just uploaded certificate) with the system viewer. */
export async function previewLocalFile(uri: string, mimeType: string): Promise<void> {
  try {
    await new File(uri).preview({ mimeType });
  } catch (error) {
    throw toApiError(error);
  }
}
