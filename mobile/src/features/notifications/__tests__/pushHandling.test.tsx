import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { Notification, NotificationResponse } from 'expo-notifications';
import type { ReactNode } from 'react';

import { presentationFor } from '../push';
import { usePushResponses, useRefreshOnNewNotifications } from '../usePushHandling';

const mockPush = jest.fn();
const mockMarkRead = jest.fn(async () => undefined);
const mockClearLast = jest.fn();
let mockLastResponse: NotificationResponse | null = null;
let mockResponseListener: ((response: NotificationResponse) => void) | null = null;
let mockReceivedListener: ((notification: Notification) => void) | null = null;

jest.mock('expo-notifications', () => ({
  getLastNotificationResponse: () => mockLastResponse,
  clearLastNotificationResponse: () => mockClearLast(),
  addNotificationResponseReceivedListener: (listener: (response: NotificationResponse) => void) => {
    mockResponseListener = listener;
    return { remove: jest.fn() };
  },
  addNotificationReceivedListener: (listener: (notification: Notification) => void) => {
    mockReceivedListener = listener;
    return { remove: jest.fn() };
  },
  addPushTokenListener: () => ({ remove: jest.fn() }),
  setNotificationHandler: jest.fn(),
  dismissAllNotificationsAsync: jest.fn(async () => undefined),
  AndroidImportance: { HIGH: 4 },
  AndroidNotificationVisibility: { PRIVATE: 0 },
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useRootNavigationState: () => ({ key: 'root' }),
}));
jest.mock('@/features/auth', () => ({
  useSessionStore: (select: (state: unknown) => unknown) =>
    select({ status: 'signedIn', user: { id: 'user-1' } }),
  onSignedOut: () => () => undefined,
  getDeviceId: async () => 'device-1',
}));
jest.mock('../api', () => ({
  markReadQuietly: (...args: unknown[]) => mockMarkRead(...(args as [])),
  notificationKeys: {
    all: ['notifications'],
    list: ['notifications', 'list'],
    unreadCount: ['notifications', 'unread-count'],
    urgent: ['notifications', 'urgent'],
  },
}));
jest.mock('@/features/leave/certificates/viewer', () => ({ clearViewedDocuments: jest.fn() }));

const NOTIFICATION_ID = '3f2a9c10-4b7d-4e21-9a55-0c1d2e3f4a5b';

function response(
  data: Record<string, unknown>,
  identifier = 'n-1',
  actionIdentifier = 'expo.modules.notifications.actions.DEFAULT',
) {
  return {
    actionIdentifier,
    notification: { request: { identifier, content: { data } } },
  } as unknown as NotificationResponse;
}

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  mockPush.mockReset();
  mockMarkRead.mockClear();
  mockClearLast.mockReset();
  mockLastResponse = null;
  mockResponseListener = null;
  mockReceivedListener = null;
});

/** A query client whose invalidations are recorded, for the refresh tests. */
function spiedClient() {
  const client = new QueryClient();
  const spy = jest.spyOn(client, 'invalidateQueries');
  const local = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, local, invalidated: () => spy.mock.calls.map(([filters]) => filters?.queryKey) };
}

describe('presentationFor (the app’s notification handler)', () => {
  it('keeps the ongoing work notification quiet', () => {
    expect(presentationFor({ source: 'attendance', presentation: 'ongoing' })).toEqual({
      shouldShowBanner: false,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    });
  });

  it('alerts for break and limit reminders', () => {
    expect(presentationFor({ source: 'attendance', presentation: 'reminder' })).toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    });
  });

  it('shows pushes as a silent banner', () => {
    const push = {
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    };
    expect(
      presentationFor({ notificationId: NOTIFICATION_ID, screen: 'LEAVE_REQUEST', id: NOTIFICATION_ID }),
    ).toEqual(push);
    expect(presentationFor(undefined)).toEqual(push);
    expect(presentationFor({ source: 'attendance' })).toEqual(push);
    expect(presentationFor({ screen: 'ANNOUNCEMENT', id: NOTIFICATION_ID, priority: 'IMPORTANT' })).toEqual(
      push,
    );
    expect(presentationFor({ screen: 'ANNOUNCEMENT', id: NOTIFICATION_ID, priority: 'NORMAL' })).toEqual(
      push,
    );
  });

  it('rings only for an Urgent announcement', () => {
    expect(presentationFor({ screen: 'ANNOUNCEMENT', id: NOTIFICATION_ID, priority: 'URGENT' })).toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    });
  });
});

describe('usePushResponses', () => {
  it('leaves a cold-start attendance action to Home: no navigation, response not cleared', async () => {
    mockLastResponse = response({ source: 'attendance', presentation: 'ongoing' }, 'a-1', 'ATTENDANCE_STOP');
    await renderHook(() => usePushResponses(), { wrapper });
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockClearLast).not.toHaveBeenCalled();
  });

  it('ignores attendance taps while running', async () => {
    await renderHook(() => usePushResponses(), { wrapper });
    await act(async () =>
      mockResponseListener?.(
        response({ source: 'attendance', presentation: 'reminder' }, 'a-2', 'ATTENDANCE_BREAK'),
      ),
    );
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockClearLast).not.toHaveBeenCalled();
  });

  it('opens the screen of a tapped push and marks it read', async () => {
    mockLastResponse = response({ notificationId: NOTIFICATION_ID, screen: 'DAY', date: '2026-11-26' });
    await renderHook(() => usePushResponses(), { wrapper });
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/hours/day/[date]', params: { date: '2026-11-26' } });
    expect(mockMarkRead).toHaveBeenCalledWith(expect.anything(), NOTIFICATION_ID);
    expect(mockClearLast).toHaveBeenCalled();
  });

  it('opens Home for a push without a notification id and marks nothing read', async () => {
    await renderHook(() => usePushResponses(), { wrapper });
    await act(async () => mockResponseListener?.(response({ screen: 'HOME' }, 'p-2')));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/' });
    expect(mockMarkRead).not.toHaveBeenCalled();
  });

  it('refreshes the leave screens when a push about a leave decision arrives in the foreground', async () => {
    const { client, local, invalidated } = spiedClient();
    await renderHook(() => usePushResponses(), { wrapper: local });
    await act(async () =>
      mockReceivedListener?.({
        request: { identifier: 'p-4', content: { data: { screen: 'LEAVE_REQUEST', id: NOTIFICATION_ID } } },
      } as unknown as Notification),
    );
    expect(invalidated()).toEqual([['notifications'], ['leave'], ['timesheets']]);
    client.clear();
  });

  it('handles each push once', async () => {
    await renderHook(() => usePushResponses(), { wrapper });
    const tapped = response({ notificationId: NOTIFICATION_ID, screen: 'HOME' }, 'p-3');
    await act(async () => mockResponseListener?.(tapped));
    await act(async () => mockResponseListener?.(tapped));
    expect(mockPush).toHaveBeenCalledTimes(1);
  });
});

describe('useRefreshOnNewNotifications', () => {
  it('refetches hours, leave and corrections when the unread count goes up', async () => {
    const { client, local, invalidated } = spiedClient();
    await renderHook(() => useRefreshOnNewNotifications(), { wrapper: local });
    await act(async () => client.setQueryData(['notifications', 'unread-count'], 2));
    await act(async () => client.setQueryData(['notifications', 'unread-count'], 1));
    expect(invalidated()).toEqual([]);
    await act(async () => client.setQueryData(['notifications', 'unread-count'], 3));
    expect(invalidated()).toEqual([['timesheets'], ['leave'], ['corrections'], ['notifications', 'urgent']]);
    client.clear();
  });

  function notification(id: string, screen: string, createdAt: string, readAt?: string) {
    return { id, type: 'LEAVE_APPROVED', target: { screen }, createdAt, ...(readAt ? { readAt } : {}) };
  }

  function list(...pages: ReturnType<typeof notification>[][]) {
    return {
      pageParams: pages.map((_, index) => index),
      pages: pages.map((items, page) => ({ items, page, size: 30, totalItems: 3, totalPages: 2 })),
    };
  }

  const LIST = ['notifications', 'list'];
  const older = notification('n-1', 'TIME_CORRECTION', '2026-12-03T09:00:00Z');

  it('refetches the leave screens when the centre’s list brings a newer leave decision (no push)', async () => {
    const { client, local, invalidated } = spiedClient();
    await renderHook(() => useRefreshOnNewNotifications(), { wrapper: local });
    // The first load is only the baseline.
    await act(async () => client.setQueryData(LIST, list([older])));
    expect(invalidated()).toEqual([]);

    const approved = notification('n-2', 'LEAVE_REQUEST', '2026-12-04T22:09:12.5Z');
    await act(async () => client.setQueryData(LIST, list([approved, older])));
    expect(invalidated()).toEqual([['leave'], ['timesheets']]);
    client.clear();
  });

  it('does nothing when the list only changes read states or loads an older page', async () => {
    const { client, local, invalidated } = spiedClient();
    await renderHook(() => useRefreshOnNewNotifications(), { wrapper: local });
    const approved = notification('n-2', 'LEAVE_REQUEST', '2026-12-04T22:09:12Z');
    await act(async () => client.setQueryData(LIST, list([approved])));
    await act(async () =>
      client.setQueryData(LIST, list([notification('n-2', 'LEAVE_REQUEST', '2026-12-04T22:09:12Z', 'now')])),
    );
    await act(async () => client.setQueryData(LIST, list([approved], [older])));
    expect(invalidated()).toEqual([]);
    client.clear();
  });

  it('takes the next user’s first list as a new baseline after the cache is cleared', async () => {
    const { client, local, invalidated } = spiedClient();
    await renderHook(() => useRefreshOnNewNotifications(), { wrapper: local });
    await act(async () => client.setQueryData(LIST, list([older])));
    await act(async () => client.removeQueries({ queryKey: LIST }));
    await act(async () =>
      client.setQueryData(LIST, list([notification('n-9', 'LEAVE_REQUEST', '2026-12-05T08:00:00Z')])),
    );
    expect(invalidated()).toEqual([]);
    client.clear();
  });
});
