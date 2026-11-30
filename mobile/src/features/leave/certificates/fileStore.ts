import { Directory, File, Paths } from 'expo-file-system';

import { extensionOf, safeFileName, type PickedFile } from './fileRules';

/**
 * Private copies of queued certificates, in the app's document folder (not the cache, which the
 * system may clear; never a shared location): `certificates/<userId>/<entryId>/<name>`.
 */
const ROOT = 'certificates';

function entryDirectory(userId: string, entryId: string): Directory {
  return new Directory(Paths.document, ROOT, userId, entryId);
}

/** Copies a picked file into the user's private folder and returns the copy's URI. */
export async function storePrivateCopy(userId: string, entryId: string, file: PickedFile): Promise<string> {
  const directory = entryDirectory(userId, entryId);
  directory.create({ intermediates: true, idempotent: true });
  const target = new File(directory, safeFileName(file.name, extensionOf(file.name) || 'jpg'));
  await new File(file.uri).copy(target);
  return target.uri;
}

/** Deletes an entry's private copy (after a confirmed upload, or when the user removes it). */
export function deletePrivateCopy(userId: string, entryId: string): void {
  const directory = entryDirectory(userId, entryId);
  if (directory.exists) directory.delete();
}

export function privateCopyExists(uri: string): boolean {
  return new File(uri).exists;
}
