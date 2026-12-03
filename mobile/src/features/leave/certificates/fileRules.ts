import { t as translate } from 'i18next';

import type { Language } from '@/i18n';

/** Certificate files the API accepts (`POST /me/documents`): photos or a PDF up to 10 MB. */
export const MAX_CERTIFICATE_BYTES = 10 * 1024 * 1024;

const TYPES_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  heic: 'image/heic',
  heif: 'image/heif',
  pdf: 'application/pdf',
};

export const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/heic', 'image/heif', 'application/pdf'];

export type FileProblem = 'DOCUMENT_TOO_LARGE' | 'DOCUMENT_TYPE_NOT_ALLOWED';

/** A picked file before it is queued; `name` is shown to the user and never logged. */
export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
}

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
}

/** The declared type when it is a known one, else the type implied by the extension. */
export function resolveMimeType(name: string, declared?: string | null): string | null {
  const lower = declared?.toLowerCase();
  const normalised = lower === 'image/jpg' ? 'image/jpeg' : lower;
  if (normalised && ALLOWED_MIME_TYPES.includes(normalised)) return normalised;
  return TYPES_BY_EXTENSION[extensionOf(name)] ?? normalised ?? null;
}

/** Checked before any upload so the employee gets the answer at once, offline too. */
export function checkFile(file: Pick<PickedFile, 'mimeType' | 'sizeBytes'>): FileProblem | null {
  if (!ALLOWED_MIME_TYPES.includes(file.mimeType)) return 'DOCUMENT_TYPE_NOT_ALLOWED';
  if (file.sizeBytes > MAX_CERTIFICATE_BYTES) return 'DOCUMENT_TOO_LARGE';
  return null;
}

export function isPdf(mimeType: string): boolean {
  return mimeType === 'application/pdf';
}

/** "1.8 MB", "420 KB" (decimal comma in German and Albanian). */
export function formatFileSize(bytes: number, language: Language = 'en'): string {
  const decimal = language === 'en' ? '.' : ',';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  const text = mb >= 10 ? String(Math.round(mb)) : mb.toFixed(1);
  return `${text.replace('.', decimal)} MB`;
}

/** File name safe for the private storage folder; keeps the extension. */
export function safeFileName(name: string, fallbackExtension: string): string {
  const extension = extensionOf(name) || fallbackExtension;
  const base =
    name
      .replace(/\.[^.]*$/, '')
      .replace(/[^\p{L}\p{N}_-]+/gu, '_')
      .slice(0, 60) || 'certificate';
  return `${base}.${extension}`;
}

/** Android's photo picker names a photo after its media ID ("66.jpg"); some pickers use a UUID. */
const MEDIA_ID = /^\d+$/;
const GENERATED_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function baseName(name: string): string {
  return name.replace(/\.[^.]*$/, '');
}

/**
 * Name shown for a photo and sent with the upload: the library's own name when it means something
 * ("IMG_2041.jpg"), else "certificate_30-11.jpg" in the app language, as drawn. The extension follows
 * the file actually handed over, which the picker may have converted (HEIC to JPEG).
 */
export function photoFileName(
  pickerName: string | null | undefined,
  mimeType: string,
  now = new Date(),
): string {
  const extension = mimeType === 'image/png' ? 'png' : mimeType.includes('hei') ? 'heic' : 'jpg';
  const base = pickerName ? baseName(pickerName) : '';
  if (base && !MEDIA_ID.test(base) && !GENERATED_ID.test(base)) return `${base}.${extension}`;
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${translate('leave:certificate.photoFileBase')}_${day}-${month}.${extension}`;
}
