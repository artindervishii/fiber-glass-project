import { Directory, File, FileMode, Paths } from 'expo-file-system';

import { ApiError, getApiBaseUrl, toApiError } from '@/api';
import { safeFileName } from '@/features/leave/certificates/fileRules';
import { accessToken } from '@/features/leave/certificates/uploader';

/**
 * Opens a file the server only hands out with the employee's token (a qualification certificate, a briefing's
 * PDF) in the system viewer, the same way leave certificates open. The copy lives in the cache only while
 * needed: screens remove it when they close, and sign-out clears it.
 */
const VIEW_DIRECTORY = 'viewed-files';
const SNIFF_BYTES = 12;

function viewDirectory(): Directory {
  return new Directory(Paths.cache, VIEW_DIRECTORY);
}

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return signature.every((value, index) => bytes[offset + index] === value);
}

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));
const HEIF_BRANDS = ['heic', 'heix', 'heif', 'mif1', 'msf1'];

/** Content type from a file's first bytes (the certificate endpoint says nothing about it up front). */
export function sniffMimeType(header: Uint8Array): string | null {
  if (startsWith(header, ascii('%PDF'))) return 'application/pdf';
  if (startsWith(header, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(header, [0x89, 0x50, 0x4e, 0x47])) return 'image/png';
  if (
    startsWith(header, ascii('ftyp'), 4) &&
    HEIF_BRANDS.some((brand) => startsWith(header, ascii(brand), 8))
  ) {
    return 'image/heic';
  }
  return null;
}

const EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/heic': 'heic',
};

function readHeader(file: File): Uint8Array {
  const handle = file.open(FileMode.ReadOnly);
  try {
    return handle.readBytesSync(SNIFF_BYTES);
  } finally {
    handle.close();
  }
}

export interface ProtectedFile {
  /** API path, e.g. `/api/v1/me/briefings/{id}/attachment`. */
  path: string;
  /** Name for the viewer's title bar. */
  fileName: string;
  /** Known content type; read from the file itself when absent. */
  mimeType?: string;
}

export async function openProtectedFile({ path, fileName, mimeType }: ProtectedFile): Promise<void> {
  const base = getApiBaseUrl();
  if (!base) throw new ApiError({ kind: 'config' });
  const directory = viewDirectory();
  directory.create({ intermediates: true, idempotent: true });
  const target = new File(directory, safeFileName(fileName, EXTENSIONS[mimeType ?? ''] ?? 'bin'));
  try {
    const file = await File.downloadFileAsync(`${base}${path}`, target, {
      headers: { Authorization: `Bearer ${await accessToken()}` },
      idempotent: true,
    });
    const type = mimeType ?? sniffMimeType(readHeader(file)) ?? 'application/octet-stream';
    await withExtension(file, fileName, type).preview({ mimeType: type });
  } catch (error) {
    throw toApiError(error);
  }
}

/** The viewer shows the file name: once the type is known, give the copy its extension (".pdf", not ".bin"). */
function withExtension(file: File, fileName: string, mimeType: string): File {
  const extension = EXTENSIONS[mimeType];
  if (!extension || file.name.endsWith(`.${extension}`)) return file;
  const name = safeFileName(fileName, extension);
  const renamed = new File(viewDirectory(), name);
  if (renamed.exists) renamed.delete();
  file.rename(name);
  return renamed;
}

/** Deletes every viewed copy. */
export function clearViewedFiles(): void {
  try {
    const directory = viewDirectory();
    if (directory.exists) directory.delete();
  } catch (error) {
    console.warn('Clearing viewed files failed', error instanceof Error ? error.name : 'unknown');
  }
}
