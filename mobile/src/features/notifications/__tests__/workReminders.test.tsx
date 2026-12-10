import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { Notification, NotificationResponse } from 'expo-notifications';
import type { ReactNode } from 'react';

import { presentationFor } from '../push';
import { usePushResponses } from '../usePushHandling';
import { dismissStaleWorkReminders, isWorkReminder, workReminderKind } from '../workReminders';

const mockPush = jest.fn();
const mockMarkRead = jest.fn(async () => undefined);
const mockClearLast = jest.fn();
const mockDismiss = jest.fn(async (_identifier: string) => undefined);
let mockPresented: () => Promise<Notification[]> = async () => [];
let mockLastResponse: NotificationResponse | null = null;
let mockResponseListener: ((response: NotificationResponse) => void) | null = null;
let mockReceivedListener: ((notification: Notification) => void) | null = null;
let mockSession: { status: string; user?: { id: string } } = { status: 'signedIn', user: { id: 'user-1' } };
let mockNavigationKey: string | undefined = 'root';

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
  getPresentedNotificationsAsync: () => mockPresented(),
  dismissNotificationAsync: (identifier: string) => mockDismiss(identifier),
  AndroidImportance: { HIGH: 4 },
  AndroidNotificationVisibility: { PRIVATE: 0, PUBLIC: 1 },
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useRootNavigationState: () => (mockNavigationKey ? { key: mockNavigationKey } : undefined),
}));
jest.mock('@/features/auth', () => ({
  useSessionStore: (select: (state: unknown) => unknown) => select(mockSession),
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

/** The payload the backend sends with every work reminder. */
function reminderData(reminder: string) {
  return { type: 'WORK_REMINDER', reminder, screen: 'HOME', date: '2026-12-10' };
}

function notification(identifier: string, data: Record<string, unknown>) {
  return { request: { identifier, content: { data } } } as unknown as Notification;
}

function tap(identifier: string, data: Record<string, unknown>) {
  return {
    actionIdentifier: 'expo.modules.notifications.actions.DEFAULT',
    notification: notification(identifier, data),
  } as unknown as NotificationResponse;
}

function spiedClient() {
  const client = new QueryClient();
  const spy = jest.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper, invalidated: () => spy.mock.calls.map(([filters]) => filters?.queryKey) };
}

beforeEach(() => {
  mockPush.mockReset();
  mockMarkRead.mockClear();
  mockClearLast.mockReset();
  mockDismiss.mockClear();
  mockPresented = async () => [];
  mockLastResponse = null;
  mockResponseListener = null;
  mockReceivedListener = null;
  mockSession = { status: 'signedIn', user: { id: 'user-1' } };
  mockNavigationKey = 'root';
});

describe('workReminderKind', () => {
  it('reads the reminder from the payload', () => {
    expect(workReminderKind(reminderData('CLOCK_IN'))).toBe('CLOCK_IN');
    expect(workReminderKind(reminderData('CLOCK_OUT_FOLLOW_UP'))).toBe('CLOCK_OUT_FOLLOW_UP');
    expect(isWorkReminder(reminderData('CLOCK_IN_FOLLOW_UP'))).toBe(true);
  });

  it('ignores other pushes and unknown kinds', () => {
    expect(workReminderKind({ screen: 'HOME' })).toBeNull();
    expect(workReminderKind({ type: 'WORK_REMINDER', reminder: 'LUNCH' })).toBeNull();
    expect(workReminderKind({ type: 'OTHER', reminder: 'CLOCK_IN' })).toBeNull();
    expect(workReminderKind(undefined)).toBeNull();
    expect(workReminderKind('CLOCK_IN')).toBeNull();
  });
});

describe('a work reminder in the foreground', () => {
  it('shows a banner with sound and no badge', () => {
    expect(presentationFor(reminderData('CLOCK_IN'))).toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    });
  });

  it('refreshes the attendance status, not the notification centre', async () => {
    const { client, wrapper, invalidated } = spiedClient();
    await renderHook(() => usePushResponses(), { wrapper });
    await act(async () => mockReceivedListener?.(notification('w-1', reminderData('CLOCK_OUT'))));
    expect(invalidated()).toEqual([['attendance']]);
    expect(mockPush).not.toHaveBeenCalled();
    client.clear();
  });
});

describe('tapping a work reminder opens Home', () => {
  it('on a cold start (the app was closed)', async () => {
    const { client, wrapper } = spiedClient();
    mockLastResponse = tap('w-1', reminderData('CLOCK_IN'));
    await renderHook(() => usePushResponses(), { wrapper });
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/' });
    expect(mockClearLast).toHaveBeenCalled();
    expect(mockMarkRead).not.toHaveBeenCalled();
    client.clear();
  });

  it('on a cold start, once the worker has unlocked and the navigator is ready', async () => {
    const { client, wrapper } = spiedClient();
    mockSession = { status: 'signedOut' };
    mockNavigationKey = undefined;
    mockLastResponse = tap('w-2', reminderData('CLOCK_OUT'));
    const { rerender } = await renderHook(() => usePushResponses(), { wrapper });
    expect(mockPush).not.toHaveBeenCalled();

    mockSession = { status: 'signedIn', user: { id: 'user-1' } };
    await rerender({});
    expect(mockPush).not.toHaveBeenCalled();

    mockNavigationKey = 'root';
    await rerender({});
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/' });
    client.clear();
  });

  it('from the background, once per notification', async () => {
    const { client, wrapper } = spiedClient();
    await renderHook(() => usePushResponses(), { wrapper });
    const tapped = tap('w-3', reminderData('CLOCK_IN_FOLLOW_UP'));
    await act(async () => mockResponseListener?.(tapped));
    await act(async () => mockResponseListener?.(tapped));
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/' });
    expect(mockMarkRead).not.toHaveBeenCalled();
    client.clear();
  });

  it('from the foreground banner', async () => {
    const { client, wrapper } = spiedClient();
    await renderHook(() => usePushResponses(), { wrapper });
    await act(async () => mockReceivedListener?.(notification('w-4', reminderData('CLOCK_OUT'))));
    await act(async () => mockResponseListener?.(tap('w-4', reminderData('CLOCK_OUT'))));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/' });
    client.clear();
  });
});

describe('dismissStaleWorkReminders', () => {
  const tray = [
    notification('in', reminderData('CLOCK_IN')),
    notification('in-2', reminderData('CLOCK_IN_FOLLOW_UP')),
    notification('out', reminderData('CLOCK_OUT')),
    notification('out-2', reminderData('CLOCK_OUT_FOLLOW_UP')),
    notification('leave', { screen: 'LEAVE_REQUEST', id: 'r-1' }),
  ];

  it('clears the clock-in reminders once the worker works', async () => {
    mockPresented = async () => tray;
    await dismissStaleWorkReminders(true);
    expect(mockDismiss.mock.calls.map(([id]) => id)).toEqual(['in', 'in-2']);
  });

  it('clears the clock-out reminders once the worker stopped', async () => {
    mockPresented = async () => tray;
    await dismissStaleWorkReminders(false);
    expect(mockDismiss.mock.calls.map(([id]) => id)).toEqual(['out', 'out-2']);
  });

  it('leaves the tray alone and does not throw when it cannot be read', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    mockPresented = async () => {
      throw new Error('unavailable');
    };
    await expect(dismissStaleWorkReminders(true)).resolves.toBeUndefined();
    expect(mockDismiss).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith('Clearing work reminders failed', 'Error');
    warn.mockRestore();
  });
});
