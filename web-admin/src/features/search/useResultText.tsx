'use client';

import { useFormatter, useNow, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { Messages } from '@/i18n/types';
import type { SearchResult } from './api';
import { Highlight } from './highlight';

const NOON = 'T12:00:00Z';

/** A correction result's title is its reason code; an unknown code reads as "other reason". */
type ReasonCode = keyof Messages['alerts']['correctionReason'];

/** What a record result says: its title (matches highlighted) and the line under it. */
export function useResultText() {
  const t = useTranslations('shell.search');
  const reasons = useTranslations('alerts.correctionReason');
  const format = useFormatter();
  const thisYear = String(useNow({ updateInterval: 3_600_000 }).getUTCFullYear());
  /** "Mon 23 Nov", with the year when it isn't this year's. */
  const day = (iso: string) =>
    format.dateTime(new Date(iso + NOON), {
      timeZone: 'UTC',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: iso.startsWith(thisYear) ? undefined : 'numeric',
    });

  return (result: SearchResult, query: string): { title: ReactNode; hint?: ReactNode } => {
    const mark = (text: string) => <Highlight text={text} query={query} />;
    const name = result.employee?.displayName ?? result.subtitle ?? '';
    switch (result.type) {
      case 'LEAVE_REQUEST':
        return {
          title: (
            <>
              {mark(name)} · {t('leaveNumber', { number: result.title })}
            </>
          ),
          hint: result.date ? t('leaveFrom', { date: day(result.date) }) : undefined,
        };
      case 'TIME_CORRECTION': {
        const reason = result.title as ReasonCode;
        return {
          title: result.date ? (
            <>
              {mark(name)} · {day(result.date)}
            </>
          ) : (
            mark(name)
          ),
          hint: reasons.has(reason) ? reasons(reason) : reasons('OTHER'),
        };
      }
      default:
        return { title: mark(result.title), hint: result.subtitle ? mark(result.subtitle) : undefined };
    }
  };
}
