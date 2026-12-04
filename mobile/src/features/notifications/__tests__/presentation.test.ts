import { initI18n } from '@/i18n';

import {
  confirmedCaption,
  groupNotifications,
  groupOf,
  isPinned,
  notificationContent,
  priorityChip,
  splitPinned,
  timeLabel,
  urgentBanner,
} from '../presentation';
import type { AppNotification, NotificationPage } from '../types';

beforeAll(() => {
  initI18n('en');
});

const notification = (overrides: Partial<AppNotification>): AppNotification => ({
  id: 'n-1',
  type: 'LEAVE_APPROVED',
  createdAt: '2026-11-30T08:14:00Z',
  params: {},
  target: { screen: 'HOME' },
  ...overrides,
});

describe('notificationContent', () => {
  it('writes leave decisions from the params (notifications/unread)', () => {
    const content = notificationContent(
      notification({
        params: {
          startDate: '2026-12-23',
          endDate: '2026-12-31',
          workingDays: '6',
          reviewerName: 'Markus Vogel',
        },
      }),
      'en',
    );
    expect(content.title).toBe('Leave request approved');
    expect(content.body).toBe('23 – 31 Dec · 6\u00a0working days · Approved by Markus Vogel');
    expect(content.iconColor).toBe('statusSuccessText');
  });

  it('localizes the same notification in German and Albanian', () => {
    const n = notification({ type: 'MISSED_CLOCK_OUT', params: { date: '2026-11-26' } });
    expect(notificationContent(n, 'en')).toMatchObject({
      title: 'You forgot to stop work',
      body: 'Thu, 26 Nov has no clock-out. Request a correction.',
    });
    expect(notificationContent(n, 'de').title).toBe('Arbeitsende vergessen');
    expect(notificationContent(n, 'sq').title).toBe('Harrove ta ndalësh punën');
  });

  it('still makes sense when params are missing', () => {
    expect(notificationContent(notification({ type: 'MISSED_CLOCK_OUT' }), 'en').body).toBe(
      'A day has no clock-out. Request a correction.',
    );
    expect(notificationContent(notification({ type: 'LEAVE_APPROVED' }), 'en').body).toBeUndefined();
    expect(
      notificationContent(notification({ type: 'SYNC_PROBLEM', params: { count: '3' } }), 'en').body,
    ).toBe('3 entries were rejected or flagged for review. Your hours show which ones.');
  });

  it('uses the announcement’s own title and body', () => {
    const content = notificationContent(
      notification({
        type: 'ANNOUNCEMENT',
        title: 'Winter safety briefing',
        body: 'Monday, 06:45 at the Leipzig depot.',
      }),
      'en',
    );
    expect(content).toMatchObject({
      title: 'Winter safety briefing',
      body: 'Company news · Monday, 06:45 at the Leipzig depot.',
    });
  });
});

describe('grouping', () => {
  const now = new Date(2026, 10, 30, 12, 0);
  const local = (day: number, hour: number) => new Date(2026, 10, day, hour, 0).toISOString();

  it('splits into Today, Yesterday and Earlier in order', () => {
    const items = [
      notification({ id: 'a', createdAt: local(30, 9) }),
      notification({ id: 'b', createdAt: local(30, 7) }),
      notification({ id: 'c', createdAt: local(29, 17) }),
      notification({ id: 'd', createdAt: local(12, 8) }),
    ];
    expect(groupNotifications(items, now).map(({ group, items: g }) => [group, g.map((n) => n.id)])).toEqual([
      ['today', ['a', 'b']],
      ['yesterday', ['c']],
      ['earlier', ['d']],
    ]);
  });

  it('shows times for recent ones and dates for older ones', () => {
    expect(groupOf(local(29, 23), now)).toBe('yesterday');
    expect(timeLabel(local(30, 9), 'today', 'en')).toBe('09:00');
    expect(timeLabel(new Date(2026, 5, 18, 16, 5).toISOString(), 'earlier', 'en')).toBe('18 Jun');
  });
});

describe('priority chip', () => {
  it('marks Important and Urgent, and nothing for Normal or system notifications', () => {
    expect(priorityChip('URGENT', 'en')).toMatchObject({ label: 'Urgent', tone: 'danger' });
    expect(priorityChip('IMPORTANT', 'en')).toMatchObject({ label: 'Important', tone: 'warning' });
    expect(priorityChip('NORMAL', 'en')).toBeNull();
    expect(priorityChip(undefined, 'en')).toBeNull();
  });

  it('is localized', () => {
    expect(priorityChip('URGENT', 'de')?.label).toBe('Dringend');
    expect(priorityChip('IMPORTANT', 'sq')?.label).toBe('E rëndësishme');
  });
});

describe('pinned announcements', () => {
  const now = new Date('2026-12-04T10:00:00Z');
  const announcement = (id: string, createdAt: string, extra: Partial<AppNotification> = {}) =>
    notification({
      id,
      type: 'ANNOUNCEMENT',
      createdAt,
      title: id,
      target: { screen: 'ANNOUNCEMENT' },
      ...extra,
    });
  const pinnedOne = announcement('pinned-old', '2026-12-03T12:00:00Z', {
    priority: 'IMPORTANT',
    pinnedUntil: '2026-12-04T12:00:00Z',
  });
  const pinnedTwo = announcement('pinned-new', '2026-12-04T08:00:00Z', {
    priority: 'IMPORTANT',
    pinnedUntil: '2026-12-05T08:00:00Z',
  });
  const expired = announcement('expired', '2026-12-02T09:00:00Z', {
    priority: 'IMPORTANT',
    pinnedUntil: '2026-12-03T09:00:00Z',
  });
  const normal = announcement('normal', '2026-12-04T09:00:00Z', { priority: 'NORMAL' });

  it('keeps an Important one pinned only until its pinnedUntil', () => {
    expect(isPinned(pinnedOne, now)).toBe(true);
    expect(isPinned(expired, now)).toBe(false);
    expect(isPinned({ ...normal, pinnedUntil: '2026-12-05T00:00:00Z' }, now)).toBe(false);
  });

  it('lifts pinned ones out of the day groups, newest first, without showing them twice', () => {
    const { pinned, rest } = splitPinned([normal, pinnedTwo, pinnedOne, expired], [pinnedOne], now);
    expect(pinned.map((n) => n.id)).toEqual(['pinned-new', 'pinned-old']);
    expect(rest.map((n) => n.id)).toEqual(['normal', 'expired']);
  });

  it('shows pinned ones from the pinned list even when they are not on the loaded pages', () => {
    const { pinned, rest } = splitPinned([normal], [pinnedOne], now);
    expect(pinned.map((n) => n.id)).toEqual(['pinned-old']);
    expect(rest.map((n) => n.id)).toEqual(['normal']);
  });

  it('has no Pinned group when nothing is pinned any more', () => {
    expect(splitPinned([normal, expired], [], now).pinned).toEqual([]);
  });
});

describe('urgent banner', () => {
  const urgent = (id: string, extra: Partial<AppNotification> = {}) =>
    notification({
      id,
      type: 'ANNOUNCEMENT',
      priority: 'URGENT',
      title: id,
      target: { screen: 'ANNOUNCEMENT' },
      ...extra,
    });
  const page = (items: AppNotification[], totalItems = items.length): NotificationPage => ({
    items,
    page: 0,
    size: 20,
    totalItems,
    totalPages: 1,
  });

  it('shows the newest unread one and counts the others', () => {
    expect(urgentBanner(page([urgent('a'), urgent('b'), urgent('c')]))).toMatchObject({
      latest: { id: 'a' },
      more: 2,
    });
    expect(urgentBanner(page([urgent('a')]))).toMatchObject({ latest: { id: 'a' }, more: 0 });
  });

  it('drops one read on this phone and counts ones beyond the page', () => {
    const read = urgent('a', { readAt: '2026-12-04T10:00:00Z' });
    expect(urgentBanner(page([read, urgent('b')]))).toMatchObject({ latest: { id: 'b' }, more: 0 });
    expect(urgentBanner(page([urgent('a'), urgent('b')], 25))).toMatchObject({ more: 24 });
  });

  it('includes Urgent announcements sent to a team (TEAM_UPDATE)', () => {
    const team = urgent('t', { type: 'TEAM_UPDATE', createdAt: '2026-12-04T22:36:21Z' });
    expect(urgentBanner(page([team, urgent('a')]))).toMatchObject({ latest: { id: 't' }, more: 1 });
    // A leave decision opens its request, never the banner, whatever its fields.
    expect(urgentBanner(page([notification({ priority: 'URGENT' })]))).toBeNull();
  });

  it('is gone when nothing urgent is unread', () => {
    expect(urgentBanner(undefined)).toBeNull();
    expect(urgentBanner(page([]))).toBeNull();
    expect(urgentBanner(page([urgent('a', { readAt: '2026-12-04T10:00:00Z' })]))).toBeNull();
  });
});

describe('confirmation caption', () => {
  const options = {
    timeZone: 'Europe/Berlin',
    language: 'en' as const,
    now: new Date('2026-12-04T15:00:00Z'),
  };

  it('says when it was confirmed, in the employee’s time zone', () => {
    expect(confirmedCaption('2026-12-04T13:05:00Z', options)).toBe(
      'You confirmed reading it today at 14:05.',
    );
    expect(confirmedCaption('2026-12-02T07:30:00Z', options)).toBe(
      'You confirmed reading it on 2 Dec at 08:30.',
    );
  });
});
