import { t as translate } from 'i18next';

import { onSignedIn, onSignedOut, setLogoutWarning } from '@/features/auth';
import { readUserJson, writeUserJson } from '@/offline/snapshot';

import type { SiteReportForm } from './form';

/**
 * Typed report text that the server does not have yet, kept on the phone in the per-user store (SQLite
 * `user_values`, the same place as the chosen job site), so nothing typed is lost offline, on a failed save
 * or when the app is closed. Only the user who typed it ever reads it back; it is removed after a
 * successful save and when that user signs out.
 */
const KEY = 'siteReports.unsaved';

export interface UnsavedReport {
  form: SiteReportForm;
  /** Report version the text was typed against. */
  baseVersion: number;
  changedAtMs: number;
}

type UnsavedMap = Record<string, UnsavedReport>;

function readAll(userId: string): UnsavedMap {
  return readUserJson<UnsavedMap>(userId, KEY) ?? {};
}

function writeAll(userId: string, map: UnsavedMap): void {
  const count = Object.keys(map).length;
  writeUserJson(userId, KEY, count > 0 ? map : null);
  setLogoutWarning('siteReports', count > 0 ? translate('siteReports:logoutWarning', { count }) : null);
}

export function readUnsaved(userId: string, reportId: string): UnsavedReport | null {
  return readAll(userId)[reportId] ?? null;
}

export function writeUnsaved(userId: string, reportId: string, entry: UnsavedReport): void {
  writeAll(userId, { ...readAll(userId), [reportId]: entry });
}

export function clearUnsaved(userId: string, reportId: string): void {
  const map = readAll(userId);
  if (!(reportId in map)) return;
  const { [reportId]: _removed, ...rest } = map;
  writeAll(userId, rest);
}

/** Report ids with text that is only on this phone. */
export function unsavedReportIds(userId: string): string[] {
  return Object.keys(readAll(userId));
}

/** Shows the log-out warning for the signed-in user's unsaved reports (after a restart). */
export function refreshUnsavedWarning(userId: string): void {
  writeAll(userId, readAll(userId));
}

let registered = false;

/**
 * Signing out deletes the user's unsaved report text (the log-out dialog warns first). An expired session
 * keeps it: it stays tied to that user and comes back after they sign in again.
 */
export function registerSiteReportCleanup(): void {
  if (registered) return;
  registered = true;
  onSignedOut(({ userId, reason }) => {
    setLogoutWarning('siteReports', null);
    if (userId && reason === 'loggedOut') writeUserJson(userId, KEY, null);
  });
  onSignedIn((user) => {
    try {
      refreshUnsavedWarning(user.id);
    } catch (error) {
      console.warn('Reading unsaved site reports failed', error instanceof Error ? error.name : 'unknown');
    }
  });
}
