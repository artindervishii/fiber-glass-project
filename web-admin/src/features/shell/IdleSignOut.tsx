'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { AUTH_ROUTES, safeNextPath } from '@/lib/auth/routes';

/** Time of the last real input in any dashboard tab of this browser, so a tab in use keeps the others open. */
export const LAST_INPUT_KEY = 'fga.lastInput';
/** How often the clock is checked: the sign-out comes at most this long after the window has passed. */
const CHECK_INTERVAL_MS = 15_000;
/** Input is shared with the other tabs at most this often. */
const SHARE_INTERVAL_MS = 10_000;
/** Real input only. Requests the page makes by itself (polling, refetches) never count. */
const INPUT_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;

function readSharedInput(): number | undefined {
  try {
    const value = Number(window.localStorage.getItem(LAST_INPUT_KEY));
    return Number.isFinite(value) && value > 0 ? value : undefined;
  } catch (error) {
    // Storage blocked by the browser (SecurityError): each tab then counts its own input only.
    if (error instanceof DOMException) return undefined;
    throw error;
  }
}

function shareInput(at: number): void {
  try {
    window.localStorage.setItem(LAST_INPUT_KEY, String(at));
  } catch (error) {
    // Storage blocked or full: the other tabs keep their own count, this one is unaffected.
    if (!(error instanceof DOMException)) throw error;
  }
}

/**
 * Signs the browser out after the company's inactivity window (Settings · Security) without real input.
 *
 * The backend's window slides with every token refresh, and the dashboard refreshes while a tab merely polls; so
 * the backend alone would keep an unattended tab signed in. This counts pointer, keyboard and focus instead. The
 * backend's window stays the hard limit; this only ends the session earlier.
 */
export function IdleSignOut({ minutes }: { minutes: number }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    const limit = minutes * 60_000;
    let lastInput = Date.now();
    let lastShared = 0;
    let signingOut = false;

    const expired = (now: number) => now - Math.max(lastInput, readSharedInput() ?? 0) >= limit;

    async function signOut() {
      if (signingOut) return;
      signingOut = true;
      const next = safeNextPath(`${window.location.pathname}${window.location.search}`);
      let ended: boolean;
      try {
        ended = (await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })).ok;
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
        // The dashboard server could not be reached; the next check tries again.
        ended = false;
      }
      if (!ended) {
        signingOut = false;
        return;
      }
      queryClient.clear();
      const params = new URLSearchParams({ idle: String(minutes) });
      if (next !== '/') params.set('next', next);
      router.replace(`${AUTH_ROUTES.sessionExpired}?${params.toString()}`);
      router.refresh();
    }

    function check() {
      if (expired(Date.now())) void signOut();
    }

    function onInput() {
      const now = Date.now();
      // Input after the window has passed (a laptop opened again, a tab brought back) does not revive the session.
      if (expired(now)) {
        void signOut();
        return;
      }
      lastInput = now;
      if (now - lastShared >= SHARE_INTERVAL_MS) {
        lastShared = now;
        shareInput(now);
      }
    }

    function onVisibility() {
      if (document.visibilityState === 'visible') check();
    }

    const options = { capture: true, passive: true } as const;
    for (const type of INPUT_EVENTS) window.addEventListener(type, onInput, options);
    window.addEventListener('focus', onInput);
    document.addEventListener('visibilitychange', onVisibility);
    const timer = window.setInterval(check, CHECK_INTERVAL_MS);
    return () => {
      for (const type of INPUT_EVENTS) window.removeEventListener(type, onInput, options);
      window.removeEventListener('focus', onInput);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
    };
  }, [minutes, queryClient, router]);

  return null;
}
