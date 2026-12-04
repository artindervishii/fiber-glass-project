import { parsePushData, queriesForTarget, routeForTarget } from '../targets';

const ID = '3f2a9c10-4b7d-4e21-9a55-0c1d2e3f4a5b';

describe('routeForTarget', () => {
  it.each([
    [
      { screen: 'LEAVE_REQUEST', id: ID },
      { pathname: '/leave/[id]', params: { id: ID } },
    ],
    [
      { screen: 'DAY', date: '2026-11-26' },
      { pathname: '/hours/day/[date]', params: { date: '2026-11-26' } },
    ],
    [
      { screen: 'TIME_CORRECTION', id: ID, date: '2026-11-26' },
      { pathname: '/hours/day/[date]', params: { date: '2026-11-26' } },
    ],
    [
      { screen: 'TIME_CORRECTION', id: ID },
      { pathname: '/hours/corrections/[id]', params: { id: ID } },
    ],
    [
      { screen: 'ANNOUNCEMENT', id: ID },
      { pathname: '/notifications/announcement/[id]', params: { id: ID } },
    ],
    [{ screen: 'HOME' }, { pathname: '/' }],
  ] as const)('%j opens %j', (target, route) => {
    expect(routeForTarget(target)).toEqual(route);
  });

  it.each([
    { screen: 'LEAVE_REQUEST' },
    { screen: 'LEAVE_REQUEST', id: '../../profile' },
    { screen: 'DAY', date: '2026-02-30' },
    { screen: 'DAY', date: 'tomorrow' },
    { screen: 'TIME_CORRECTION' },
    { screen: 'ANNOUNCEMENT', id: 'not-a-uuid' },
  ] as const)('falls back to the notification centre for %j', (target) => {
    expect(routeForTarget(target)).toEqual({ pathname: '/notifications' });
  });
});

describe('parsePushData', () => {
  it('reads the target and the notification id', () => {
    expect(parsePushData({ notificationId: ID, screen: 'DAY', date: '2026-11-26' })).toEqual({
      notificationId: ID,
      target: { screen: 'DAY', date: '2026-11-26' },
    });
  });

  it('ignores payloads without a known screen', () => {
    expect(parsePushData(undefined)).toBeNull();
    expect(parsePushData({ screen: 'SETTINGS' })).toBeNull();
    expect(parsePushData({ title: 'hello' })).toBeNull();
  });

  it('drops a malformed notification id but keeps the target', () => {
    expect(parsePushData({ notificationId: 42, screen: 'HOME' })).toEqual({ target: { screen: 'HOME' } });
  });
});

describe('queriesForTarget', () => {
  it('refreshes the leave screens and the hours after a leave decision', () => {
    expect(queriesForTarget('LEAVE_REQUEST')).toEqual([['leave'], ['timesheets']]);
  });

  it('refreshes the corrections and the hours after a correction decision', () => {
    expect(queriesForTarget('TIME_CORRECTION')).toEqual([['corrections'], ['timesheets']]);
  });

  it('leaves everything else alone', () => {
    expect(queriesForTarget('ANNOUNCEMENT')).toEqual([]);
    expect(queriesForTarget('HOME')).toEqual([]);
    expect(queriesForTarget(undefined)).toEqual([]);
  });
});
