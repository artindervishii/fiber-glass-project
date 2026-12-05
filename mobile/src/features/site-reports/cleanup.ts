import { onSignedOut } from '@/features/auth';
import { clearViewedFiles } from '@/features/briefings/protectedFile';

import { clearPreparedPhotos } from './photos';
import { registerSiteReportCleanup } from './unsaved';

let registered = false;

/**
 * When a session ends: unsaved site report text goes on sign-out (see `registerSiteReportCleanup`), and the
 * photo copies waiting for upload and the briefing PDFs and certificates opened on this phone always go.
 * Call once at startup.
 */
export function registerWorkRecordsCleanup(): void {
  if (registered) return;
  registered = true;
  registerSiteReportCleanup();
  onSignedOut(() => {
    clearPreparedPhotos();
    clearViewedFiles();
  });
}
