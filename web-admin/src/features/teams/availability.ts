'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';
import type { LegendItem } from '@/components/charts/Charts';
import type { StatusBarSegment } from '@/components/data/Stat';
import type { DashboardOverview } from './api';

/** Colours of the live attendance states, matching the status dots (Working green, On break amber, …). */
export const AVAILABILITY_COLORS = {
  working: 'bg-status-success',
  onBreak: 'bg-status-warning',
  notStarted: 'bg-admin-border-strong',
  onLeave: 'bg-admin-status-violet-text',
} as const;

type AvailabilityKey = keyof typeof AVAILABILITY_COLORS;
const KEYS = Object.keys(AVAILABILITY_COLORS) as AvailabilityKey[];

/**
 * The "who is where today" bar from the backend's counts: working, on break, not started (scheduled, no session
 * yet) and on approved leave. Nothing is computed here; each segment is one of the backend's figures.
 */
export function useAvailability() {
  const t = useTranslations('common.status');
  const label = useMemo<Record<AvailabilityKey, string>>(
    () => ({
      working: t('WORKING'),
      onBreak: t('ON_BREAK'),
      notStarted: t('NOT_STARTED'),
      onLeave: t('ON_LEAVE'),
    }),
    [t],
  );
  const legend = useMemo<LegendItem[]>(
    () => KEYS.map((key) => ({ key, label: label[key], className: AVAILABILITY_COLORS[key] })),
    [label],
  );
  const segments = useCallback(
    (overview: Pick<DashboardOverview, 'attendance' | 'leave'>): StatusBarSegment[] => {
      const values: Record<AvailabilityKey, number> = {
        working: overview.attendance?.workingNow ?? 0,
        onBreak: overview.attendance?.onBreak ?? 0,
        notStarted: overview.attendance?.notStartedToday ?? 0,
        onLeave: overview.leave?.onLeaveToday ?? 0,
      };
      return KEYS.map((key) => ({
        key,
        label: label[key],
        value: values[key],
        className: AVAILABILITY_COLORS[key],
      }));
    },
    [label],
  );
  return { legend, segments, label };
}
