'use client';

import type { ReactNode } from 'react';
import { installAlbanianDates } from './albanianDates';

// When this module loads: before NextIntlClientProvider (rendered inside it) takes Intl.DateTimeFormat for its
// formatters. Installing it further down the tree would be too late in the browser.
installAlbanianDates();

/** Wraps the intl provider so the browser formats Albanian dates exactly as the server does (see albanianDates). */
export function AlbanianDatesProvider({ children }: { children: ReactNode }) {
  return children;
}
