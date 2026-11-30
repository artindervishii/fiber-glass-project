/**
 * Dev-only notification mocks (EXPO_PUBLIC_API_MOCKS=1), shaped like the real contract. Decisions made
 * by the leave and correction mocks show up here as notifications. Deleted before release.
 */
import { addDays } from 'date-fns';

import { defineMocks, json, noContent, problem } from '@/api/mocks';
import { mockCorrections } from '@/features/corrections/mocks';
import { mockLeaveDecisions } from '@/features/leave/mocks';
import { toIsoDate } from '@/i18n/format';

import type { Announcement, AppNotification } from './types';

const ANNOUNCEMENT_ID = '0a7c0000-0000-4000-8000-000000000001';

function at(daysAgo: number, hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  const date = addDays(new Date(), -daysAgo);
  date.setHours(h, m, 0, 0);
  return date.toISOString();
}

function previousWorkday(): string {
  let cursor = addDays(new Date(), -1);
  while (cursor.getDay() === 0 || cursor.getDay() === 6) cursor = addDays(cursor, -1);
  return toIsoDate(cursor);
}

const year = new Date().getFullYear();

const notifications: AppNotification[] = [
  {
    id: '0b0e0000-0000-4000-8000-000000000001',
    type: 'LEAVE_APPROVED',
    createdAt: at(0, '09:14'),
    params: {
      startDate: `${year}-12-23`,
      endDate: `${year}-12-31`,
      workingDays: '6',
      reviewerName: 'Markus Vogel',
    },
    target: { screen: 'LEAVE_REQUEST', id: '0b0e0000-0000-4000-8000-0000000000aa' },
  },
  {
    id: '0b0e0000-0000-4000-8000-000000000002',
    type: 'MISSED_CLOCK_OUT',
    createdAt: at(0, '07:05'),
    params: { date: previousWorkday() },
    target: { screen: 'DAY', date: previousWorkday() },
  },
  {
    id: '0b0e0000-0000-4000-8000-000000000003',
    type: 'ANNOUNCEMENT',
    createdAt: at(0, '06:30'),
    title: 'Winter safety briefing',
    body: 'Monday, 06:45 at the Leipzig depot.',
    params: {},
    target: { screen: 'ANNOUNCEMENT', id: ANNOUNCEMENT_ID },
  },
  {
    id: '0b0e0000-0000-4000-8000-000000000004',
    type: 'SYNC_PROBLEM',
    createdAt: at(1, '17:02'),
    readAt: at(1, '17:30'),
    params: { count: '1' },
    target: { screen: 'HOME' },
  },
  {
    id: '0b0e0000-0000-4000-8000-000000000005',
    type: 'CORRECTION_APPROVED',
    createdAt: at(1, '11:48'),
    readAt: at(1, '12:00'),
    params: { date: toIsoDate(addDays(new Date(), -20)), reviewerName: 'Markus Vogel' },
    target: { screen: 'DAY', date: toIsoDate(addDays(new Date(), -20)) },
  },
  {
    id: '0b0e0000-0000-4000-8000-000000000006',
    type: 'LEAVE_REJECTED',
    createdAt: `${year}-06-18T14:05:00Z`,
    readAt: `${year}-06-18T15:00:00Z`,
    params: {
      startDate: `${year}-06-19`,
      endDate: `${year}-06-19`,
      leaveType: 'UNPAID',
      reviewerName: 'Markus Vogel',
    },
    target: { screen: 'LEAVE_REQUEST', id: '0b0e0000-0000-4000-8000-0000000000bb' },
  },
];

const announcement: Announcement = {
  id: ANNOUNCEMENT_ID,
  title: 'Winter safety briefing',
  body: 'All crews attend the winter safety briefing before the shift on Monday. Working time starts at 06:45 that day.\n\nTopics: trench shoring in frost, visibility at night, handling cable drums.',
  audience: 'ALL',
  teams: [],
  publishedAt: at(0, '06:30'),
  publishedByName: 'Markus Vogel',
  publishedByJobTitle: 'Site Supervisor, Crew 4',
  eventStartsAt: at(-1, '06:45'),
  eventEndsAt: at(-1, '07:30'),
  locationName: 'Leipzig depot',
  locationAddress: 'Torgauer Straße 231, 04347 Leipzig',
};

const known = new Set(notifications.map((n) => n.id));

/** Turns decisions of the leave and correction mocks into notifications (once each). */
function collect(): void {
  for (const { request, decidedAt } of mockLeaveDecisions) {
    const id = `0b0e1eae-0000-4000-8000-${request.id.slice(-12)}`;
    if (known.has(id)) continue;
    known.add(id);
    notifications.unshift({
      id,
      type: request.status === 'APPROVED' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
      createdAt: decidedAt,
      params: {
        startDate: request.startDate,
        endDate: request.endDate,
        workingDays: String(request.workingDays),
        leaveType: request.type,
        reviewerName: request.decidedByName ?? 'Markus Vogel',
      },
      target: { screen: 'LEAVE_REQUEST', id: request.id },
    });
  }
  for (const correction of mockCorrections) {
    if (correction.status !== 'APPROVED' && correction.status !== 'REJECTED') continue;
    const id = `0b0ec0aa-0000-4000-8000-${correction.id.slice(-12)}`;
    if (known.has(id)) continue;
    known.add(id);
    notifications.unshift({
      id,
      type: correction.status === 'APPROVED' ? 'CORRECTION_APPROVED' : 'CORRECTION_REJECTED',
      createdAt: correction.decidedAt ?? new Date().toISOString(),
      params: { date: correction.date, reviewerName: correction.decidedByName ?? 'Markus Vogel' },
      target: { screen: 'TIME_CORRECTION', id: correction.id, date: correction.date },
    });
  }
}

export default defineMocks([
  {
    method: 'GET',
    path: '/api/v1/me/notifications',
    handle: ({ query }) => {
      collect();
      const page = Number(query.get('page') ?? 0);
      const size = Number(query.get('size') ?? 20);
      const unreadOnly = query.get('unreadOnly') === 'true';
      const all = notifications
        .filter((n) => !unreadOnly || !n.readAt)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return json(200, {
        items: all.slice(page * size, page * size + size),
        page,
        size,
        totalItems: all.length,
        totalPages: Math.max(1, Math.ceil(all.length / size)),
      });
    },
  },
  {
    method: 'GET',
    path: '/api/v1/me/notifications/unread-count',
    delayMs: 150,
    handle: () => {
      collect();
      return json(200, { count: notifications.filter((n) => !n.readAt).length });
    },
  },
  {
    method: 'POST',
    path: '/api/v1/me/notifications/read-all',
    handle: () => {
      const now = new Date().toISOString();
      for (const n of notifications) n.readAt ??= now;
      return noContent();
    },
  },
  {
    method: 'POST',
    path: '/api/v1/me/notifications/{id}/read',
    handle: ({ params }) => {
      const found = notifications.find((n) => n.id === params.id);
      if (!found) return problem(404, 'NOT_FOUND');
      found.readAt ??= new Date().toISOString();
      return noContent();
    },
  },
  {
    method: 'POST',
    path: '/api/v1/me/notifications/{id}/unread',
    handle: ({ params }) => {
      const found = notifications.find((n) => n.id === params.id);
      if (!found) return problem(404, 'NOT_FOUND');
      delete found.readAt;
      return noContent();
    },
  },
  {
    method: 'GET',
    path: '/api/v1/me/announcements/{id}',
    handle: ({ params }) =>
      params.id === ANNOUNCEMENT_ID ? json(200, announcement) : problem(404, 'NOT_FOUND'),
  },
  { method: 'PUT', path: '/api/v1/me/devices/{deviceId}', handle: () => noContent() },
  { method: 'DELETE', path: '/api/v1/me/devices/{deviceId}', handle: () => noContent() },
]);
