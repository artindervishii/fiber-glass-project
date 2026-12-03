'use client';

import { useFormatter, useNow, useTimeZone, useTranslations } from 'next-intl';
import { isIsoDate, todayIn, toDate } from '@/components/date/dates';
import type { AuditEvent } from './api';
import { humanizeCode, recordLabel } from './auditView';

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const CODE = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/;

/** "8:00": lengths of time are recorded in minutes. */
function minutesText(minutes: number): string {
  const sign = minutes < 0 ? '−' : '';
  const value = Math.abs(minutes);
  return `${sign}${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}

/** Names of actions, record types and recorded fields, and recorded values as people read them. */
export function useAuditText() {
  const t = useTranslations('audit');
  const format = useFormatter();
  // Codes come from the backend and may be newer than the translations: looked up by name, with a fallback.
  const lookup = t as unknown as { (key: string): string; has: (key: string) => boolean };
  const named = (group: 'actions' | 'entities' | 'fields' | 'values', code: string) =>
    lookup.has(`${group}.${code}`) ? lookup(`${group}.${code}`) : humanizeCode(code);

  const action = (code: string) => named('actions', code);
  const entity = (code: string) => named('entities', code);
  const field = (key: string) => named('fields', key);
  const code = (value: string) => named('values', value);

  const value = (key: string, recorded: unknown): string => {
    if (recorded === undefined || recorded === null || recorded === '') return '—';
    if (typeof recorded === 'boolean') return recorded ? t('yes') : t('no');
    if (typeof recorded === 'number') {
      if (/Minutes$/.test(key)) return minutesText(recorded);
      if (key === 'sizeBytes') {
        return t('kilobytes', { size: format.number(recorded / 1024, { maximumFractionDigits: 0 }) });
      }
      return format.number(recorded);
    }
    if (typeof recorded === 'string') {
      if (INSTANT.test(recorded)) {
        return format.dateTime(new Date(recorded), { dateStyle: 'medium', timeStyle: 'short' });
      }
      if (isIsoDate(recorded)) return format.dateTime(toDate(recorded), { dateStyle: 'medium' });
      if (CODE.test(recorded)) return code(recorded);
      return recorded;
    }
    if (Array.isArray(recorded)) {
      return recorded.length === 0 ? '—' : recorded.map((item) => value(key, item)).join(', ');
    }
    return Object.entries(recorded as Record<string, unknown>)
      .map(([inner, innerValue]) => `${field(inner)}: ${value(inner, innerValue)}`)
      .join(' · ');
  };

  /** "Arben Krasniqi · Leave request L-2026-0004" */
  const affected = (entry: AuditEvent) => {
    const label = recordLabel(entry.details);
    const kind = label ? `${entity(entry.entityType)} ${label}` : entity(entry.entityType);
    return { primary: entry.subject?.displayName ?? kind, secondary: entry.subject ? kind : undefined };
  };

  const actor = (entry: Pick<AuditEvent, 'actorName'>) => entry.actorName ?? t('system');

  return { action, entity, field, value, affected, actor };
}

/** "Today 10:55", "Yesterday 17:50", otherwise "Mon, 23 Nov, 08:14", in the viewer's time zone. */
export function useEntryTime() {
  const t = useTranslations('audit');
  const format = useFormatter();
  const timeZone = useTimeZone() ?? 'UTC';
  const now = useNow({ updateInterval: 60_000 });
  return (instant: string) => {
    const at = new Date(instant);
    const time = format.dateTime(at, { hour: '2-digit', minute: '2-digit' });
    const day = todayIn(timeZone, at);
    if (day === todayIn(timeZone, now)) return t('today', { time });
    if (day === todayIn(timeZone, new Date(now.getTime() - 86_400_000))) return t('yesterday', { time });
    const sameYear = day.slice(0, 4) === todayIn(timeZone, now).slice(0, 4);
    return format.dateTime(at, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      ...(sameYear ? {} : { year: 'numeric' }),
      hour: '2-digit',
      minute: '2-digit',
    });
  };
}
