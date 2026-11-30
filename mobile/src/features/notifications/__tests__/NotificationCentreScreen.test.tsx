import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { installFetch, jsonResponse } from '@/api/__tests__/testServer';
import { useToastStore } from '@/components';
import { clearTestClients, freezeToday, renderScreen } from '@/features/hours/__tests__/renderScreen';

import { notificationKeys } from '../api';
import { NotificationCentreScreen } from '../NotificationCentreScreen';
import type { AppNotification } from '../types';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));
jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
  MOCKS_ENABLED: false,
}));
jest.mock('../PushSoftPrompt', () => ({ PushSoftPrompt: () => null }));

const LEAVE_ID = '3f2a9c10-4b7d-4e21-9a55-0c1d2e3f4a5b';

const items: AppNotification[] = [
  {
    id: 'n1',
    type: 'LEAVE_APPROVED',
    createdAt: new Date(2026, 10, 30, 9, 14).toISOString(),
    params: {
      startDate: '2026-12-23',
      endDate: '2026-12-31',
      workingDays: '6',
      reviewerName: 'Markus Vogel',
    },
    target: { screen: 'LEAVE_REQUEST', id: LEAVE_ID },
  },
  {
    id: 'n2',
    type: 'MISSED_CLOCK_OUT',
    createdAt: new Date(2026, 10, 30, 7, 5).toISOString(),
    params: { date: '2026-11-26' },
    target: { screen: 'DAY', date: '2026-11-26' },
  },
  {
    id: 'n3',
    type: 'CORRECTION_APPROVED',
    createdAt: new Date(2026, 10, 29, 11, 48).toISOString(),
    readAt: new Date(2026, 10, 29, 12, 0).toISOString(),
    params: { date: '2026-11-10' },
    target: { screen: 'DAY', date: '2026-11-10' },
  },
];

const page = (list: AppNotification[]) => ({
  items: list,
  page: 0,
  size: 30,
  totalItems: list.length,
  totalPages: 1,
});

beforeEach(() => {
  freezeToday(new Date(2026, 10, 30, 9, 20));
  mockPush.mockReset();
  useToastStore.setState({ current: null, queue: [] });
});
afterEach(() => {
  clearTestClients();
  jest.useRealTimers();
});

describe('NotificationCentreScreen', () => {
  it('groups notifications and shows what is unread (notifications/unread)', async () => {
    installFetch({ 'GET /api/v1/me/notifications': () => jsonResponse(200, page(items)) });
    await renderScreen(<NotificationCentreScreen />);
    expect(await screen.findByText('Today · 2 new')).toBeTruthy();
    expect(screen.getByText('Yesterday')).toBeTruthy();
    expect(screen.getByText('Leave request approved')).toBeTruthy();
    expect(screen.getByText('23 – 31 Dec · 6 working days · Approved by Markus Vogel')).toBeTruthy();
    expect(screen.getByLabelText(/^Unread, You forgot to stop work/)).toBeTruthy();
  });

  it('opens the screen a notification is about and marks it read', async () => {
    const server = installFetch({
      'GET /api/v1/me/notifications': () => jsonResponse(200, page(items)),
      'POST /api/v1/me/notifications/n1/read': () => new Response(null, { status: 204 }),
      'GET /api/v1/me/notifications/unread-count': () => jsonResponse(200, { count: 1 }),
    });
    const { client } = await renderScreen(<NotificationCentreScreen />);
    client.setQueryData(notificationKeys.unreadCount, 2);

    await fireEvent.press(await screen.findByTestId('notification-n1'));

    expect(mockPush).toHaveBeenCalledWith({ pathname: '/leave/[id]', params: { id: LEAVE_ID } });
    await waitFor(() => expect(server.count('POST /api/v1/me/notifications/n1/read')).toBe(1));
    expect(await screen.findByText('Today · 1 new')).toBeTruthy();
  });

  it('marks all read and undoes it from the toast (notifications/marked-as-read)', async () => {
    const server = installFetch({
      'GET /api/v1/me/notifications': () => jsonResponse(200, page(items)),
      'POST /api/v1/me/notifications/read-all': () => new Response(null, { status: 204 }),
      'POST /api/v1/me/notifications/n1/unread': () => new Response(null, { status: 204 }),
      'POST /api/v1/me/notifications/n2/unread': () => new Response(null, { status: 204 }),
      'GET /api/v1/me/notifications/unread-count': () => jsonResponse(200, { count: 0 }),
    });
    const { client } = await renderScreen(<NotificationCentreScreen />);
    client.setQueryData(notificationKeys.unreadCount, 2);
    await screen.findByText('Today · 2 new');

    await fireEvent.press(screen.getByTestId('notifications-read-all'));
    await waitFor(() => expect(useToastStore.getState().current?.message).toBe('2 marked as read'));
    expect(screen.getByText('Today')).toBeTruthy();
    expect(client.getQueryData(notificationKeys.unreadCount)).toBe(0);

    useToastStore.getState().current?.action?.onPress();
    await waitFor(() => expect(server.count('POST /api/v1/me/notifications/n1/unread')).toBe(1));
    expect(server.count('POST /api/v1/me/notifications/n2/unread')).toBe(1);
    expect(await screen.findByText('Today · 2 new')).toBeTruthy();
  });

  it('shows the empty state with the way to notification settings (notifications/empty)', async () => {
    installFetch({ 'GET /api/v1/me/notifications': () => jsonResponse(200, page([])) });
    await renderScreen(<NotificationCentreScreen />);
    expect(await screen.findByText('You’re all caught up')).toBeTruthy();
    expect(screen.queryByTestId('notifications-read-all')).toBeNull();
    await fireEvent.press(screen.getByText('Notification settings'));
    expect(mockPush).toHaveBeenCalledWith('/profile/notifications');
  });
});
