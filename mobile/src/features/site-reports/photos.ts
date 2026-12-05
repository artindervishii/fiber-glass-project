import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths, UploadType } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import { ApiError, apiErrorFromResponse, getApiBaseUrl, refreshAccessToken, toApiError } from '@/api';
import { sniffMimeType } from '@/features/briefings/protectedFile';
import { MAX_CERTIFICATE_BYTES } from '@/features/leave/certificates/fileRules';
import { PickerPermissionError } from '@/features/leave/certificates/pickers';
import { accessToken } from '@/features/leave/certificates/uploader';

import { reportPath } from './api';
import { PhotoFormatError, stripJpegMetadata, stripPngMetadata } from './photoMetadata';
import type { SiteReportPhotoResponse } from './types';

/** Re-encoding quality: the picker hands over a fresh JPEG, which keeps photos well under the 10 MB limit. */
const PHOTO_QUALITY = 0.7;
const PHOTO_DIRECTORY = 'site-report-photos';

export interface PreparedPhoto {
  uri: string;
  mimeType: string;
  sizeBytes: number;
}

function photoDirectory(): Directory {
  const directory = new Directory(Paths.cache, PHOTO_DIRECTORY);
  directory.create({ intermediates: true, idempotent: true });
  return directory;
}

const problem = (code: 'DOCUMENT_TOO_LARGE' | 'DOCUMENT_TYPE_NOT_ALLOWED') =>
  new ApiError({ kind: 'http', status: code === 'DOCUMENT_TOO_LARGE' ? 413 : 415, code });

/**
 * Copies a picked photo without its metadata (location, camera, thumbnails) into the app's cache and deletes
 * the picker's copy. Only JPEG and PNG get here: the picker re-encodes everything else to JPEG.
 */
export async function preparePhoto(uri: string): Promise<PreparedPhoto> {
  const source = new File(uri);
  const bytes = await source.bytes();
  const mimeType = sniffMimeType(bytes.subarray(0, 12));
  let clean: Uint8Array;
  try {
    if (mimeType === 'image/jpeg') clean = stripJpegMetadata(bytes);
    else if (mimeType === 'image/png') clean = stripPngMetadata(bytes);
    else throw problem('DOCUMENT_TYPE_NOT_ALLOWED');
  } catch (error) {
    if (error instanceof PhotoFormatError) throw problem('DOCUMENT_TYPE_NOT_ALLOWED');
    throw error;
  } finally {
    deleteQuietly(source);
  }
  if (clean.length > MAX_CERTIFICATE_BYTES) throw problem('DOCUMENT_TOO_LARGE');
  const target = new File(photoDirectory(), `${randomUUID()}.${mimeType === 'image/png' ? 'png' : 'jpg'}`);
  target.write(clean);
  return { uri: target.uri, mimeType, sizeBytes: clean.length };
}

function deleteQuietly(file: File): void {
  try {
    if (file.exists) file.delete();
  } catch (error) {
    console.warn('Removing a photo copy failed', error instanceof Error ? error.name : 'unknown');
  }
}

/** Removes a prepared photo once it is uploaded or dropped. */
export function discardPhoto(uri: string): void {
  deleteQuietly(new File(uri));
}

/** Removes every prepared photo (sign-out). */
export function clearPreparedPhotos(): void {
  try {
    const directory = new Directory(Paths.cache, PHOTO_DIRECTORY);
    if (directory.exists) directory.delete();
  } catch (error) {
    console.warn('Clearing prepared photos failed', error instanceof Error ? error.name : 'unknown');
  }
}

/** Takes a photo with the camera; null when cancelled. */
export async function takeSitePhoto(): Promise<string | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) throw new PickerPermissionError('camera');
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: PHOTO_QUALITY,
    exif: false,
  });
  return result.canceled ? null : (result.assets[0]?.uri ?? null);
}

/** Picks a photo from the library; null when cancelled. */
export async function chooseSitePhoto(): Promise<string | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new PickerPermissionError('library');
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: PHOTO_QUALITY,
    exif: false,
    allowsMultipleSelection: false,
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  return result.canceled ? null : (result.assets[0]?.uri ?? null);
}

function parseBody(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    // Not JSON (a proxy page): the status alone classifies the error.
    return null;
  }
}

export interface PhotoUploadOptions {
  caption?: string;
  /** 0..1 while the bytes go out. */
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

async function uploadOnce(
  reportId: string,
  photo: PreparedPhoto,
  token: string,
  options: PhotoUploadOptions,
) {
  const base = getApiBaseUrl();
  if (!base) throw new ApiError({ kind: 'config' });
  const caption = options.caption?.trim();
  const task = new File(photo.uri).createUploadTask(`${base}${reportPath(reportId)}/photos`, {
    httpMethod: 'POST',
    uploadType: UploadType.MULTIPART,
    fieldName: 'file',
    mimeType: photo.mimeType,
    ...(caption ? { parameters: { caption } } : {}),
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
 * `POST /me/site-reports/{id}/photos` (multipart `file` + optional `caption`) with progress. Refreshes the
 * access token once on 401 AUTH_TOKEN_EXPIRED. Never logs the photo or its caption.
 */
export async function uploadSitePhoto(
  reportId: string,
  photo: PreparedPhoto,
  options: PhotoUploadOptions = {},
): Promise<SiteReportPhotoResponse> {
  let result = await uploadOnce(reportId, photo, await accessToken(), options);
  if (result.status === 401) {
    const unauthorized = apiErrorFromResponse(result.status, parseBody(result.body));
    if (unauthorized.code === 'AUTH_TOKEN_EXPIRED') {
      const fresh = await refreshAccessToken();
      if (fresh) result = await uploadOnce(reportId, photo, fresh, options);
    }
  }
  if (result.status < 200 || result.status >= 300) {
    throw apiErrorFromResponse(result.status, parseBody(result.body));
  }
  return parseBody(result.body) as SiteReportPhotoResponse;
}
