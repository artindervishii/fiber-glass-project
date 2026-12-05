import { initI18n } from '@/i18n';

import { notificationContent } from '../presentation';
import { parsePushData, queriesForTarget, routeForTarget } from '../targets';
import type { AppNotification, NotificationTarget } from '../types';

const ID = '3f2a9c10-4b7d-4e21-9a55-0c1d2e3f4a5b';

beforeAll(() => {
  initI18n('en');
});

// Phase-4 screens and types are not in the generated schema yet.
const target = (screen: string, id?: string) => ({ screen, ...(id ? { id } : {}) }) as NotificationTarget;
const notification = (type: string, params: Record<string, string>): AppNotification =>
  ({
    id: 'n-1',
    type,
    createdAt: '2026-12-05T06:00:00Z',
    params,
    target: target('HOME'),
  }) as unknown as AppNotification;

describe('qualification and briefing notifications', () => {
  it('open the qualification list and the briefing', () => {
    expect(routeForTarget(target('QUALIFICATIONS'))).toEqual({ pathname: '/profile/qualifications' });
    expect(routeForTarget(target('BRIEFING', ID))).toEqual({
      pathname: '/briefings/[id]',
      params: { id: ID },
    });
    expect(routeForTarget(target('BRIEFING', 'not-a-uuid'))).toEqual({ pathname: '/briefings' });
  });

  it('refresh the matching lists', () => {
    expect(queriesForTarget(target('QUALIFICATIONS').screen)).toEqual([['qualifications']]);
    expect(queriesForTarget(target('BRIEFING').screen)).toEqual([['briefings']]);
  });

  it('are understood in push data', () => {
    expect(parsePushData({ screen: 'BRIEFING', id: ID, notificationId: ID })).toEqual({
      notificationId: ID,
      target: { screen: 'BRIEFING', id: ID },
    });
    expect(parsePushData({ screen: 'QUALIFICATIONS' })).toEqual({ target: { screen: 'QUALIFICATIONS' } });
    expect(parsePushData({ screen: 'SITE_REPORT' })).toBeNull();
  });

  it('write their own titles and lines from the params', () => {
    expect(
      notificationContent(
        notification('QUALIFICATION_EXPIRING', { typeName: 'First aider', expiresOn: '2026-12-20' }),
        'en',
      ),
    ).toMatchObject({ title: 'A qualification expires soon', body: 'First aider · expires 20 Dec' });
    expect(
      notificationContent(notification('QUALIFICATION_EXPIRED', { typeName: 'Working at heights' }), 'en'),
    ).toMatchObject({ title: 'A qualification has expired', body: 'Working at heights' });
    expect(
      notificationContent(
        notification('BRIEFING_REMINDER', { title: 'Yearly safety instruction', dueOn: '2026-12-12' }),
        'en',
      ),
    ).toMatchObject({
      title: 'Reminder: safety briefing to confirm',
      body: 'Yearly safety instruction · due 12 Dec',
    });
    expect(notificationContent(notification('BRIEFING_ASSIGNED', {}), 'en')).toMatchObject({
      title: 'New safety briefing to confirm',
    });
  });
});
