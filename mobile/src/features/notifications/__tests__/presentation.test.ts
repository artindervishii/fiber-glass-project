import { initI18n } from '@/i18n';

import { groupNotifications, groupOf, notificationContent, timeLabel } from '../presentation';
import type { AppNotification } from '../types';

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
    expect(content.body).toBe('23 – 31 Dec · 6 working days · Approved by Markus Vogel');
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
    ).toBe('3 entries could not be sent. Open to try again.');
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
