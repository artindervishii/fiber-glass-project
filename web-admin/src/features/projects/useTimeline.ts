'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { useFormat } from '@/features/reports/format';
import type { Project } from './api';

export interface Timeline {
  /** Two lines in tables: "2 Mar 2026" over "to 18 Dec 2026". */
  primary: string;
  secondary?: string;
  /** One line: "2 Mar – 18 Dec 2026", "From 2 Mar 2026". */
  line: string;
}

/** A project's planned dates as the lists and the project page show them; undefined without any dates. */
export function useTimeline() {
  const t = useTranslations('projects.timeline');
  const format = useFormat();
  return useCallback(
    (project: Pick<Project, 'startsOn' | 'endsOn'>): Timeline | undefined => {
      const { startsOn, endsOn } = project;
      if (startsOn && endsOn) {
        return {
          primary: format.date(startsOn),
          secondary: t('to', { date: format.date(endsOn) }),
          line: format.range(startsOn, endsOn),
        };
      }
      if (startsOn) {
        const from = t('from', { date: format.date(startsOn) });
        return { primary: from, secondary: t('openEnd'), line: from };
      }
      if (endsOn) {
        const until = t('until', { date: format.date(endsOn) });
        return { primary: until, line: until };
      }
      return undefined;
    },
    [format, t],
  );
}
