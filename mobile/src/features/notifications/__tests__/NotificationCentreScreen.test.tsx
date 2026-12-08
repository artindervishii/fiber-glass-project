import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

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
    expect(screen.queryByTestId('notifications-pinned')).toBeNull();
  });

  it('marks Urgent and Important announcements with a chip and nothing else', async () => {
    const announcement = (id: string, priority: AppNotification['priority'], title: string) => ({
      id,
      type: 'ANNOUNCEMENT' as const,
      priority,
      title,
      createdAt: new Date(2026, 10, 30, 8, 0).toISOString(),
      params: {},
      target: { screen: 'ANNOUNCEMENT' as const, id: LEAVE_ID },
    });
    installFetch({
      'GET /api/v1/me/notifications': () =>
        jsonResponse(
          200,
          page([
            announcement('n-gas', 'URGENT', 'Gas leak at Lot 4'),
            announcement('n-vest', 'IMPORTANT', 'New safety vests'),
            announcement('n-party', 'NORMAL', 'Christmas party'),
            ...items,
          ]),
        ),
    });
    await renderScreen(<NotificationCentreScreen />);

    expect(await screen.findByTestId('notification-n-gas-priority')).toBeTruthy();
    expect(within(screen.getByTestId('notification-n-gas')).getByText('Urgent')).toBeTruthy();
    expect(within(screen.getByTestId('notification-n-vest')).getByText('Important')).toBeTruthy();
    expect(screen.queryByTestId('notification-n-party-priority')).toBeNull();
    expect(screen.queryByTestId('notification-n1-priority')).toBeNull();
    expect(screen.getAllByText(/^(Urgent|Important)$/)).toHaveLength(2);
  });

  it('pins an Important announcement above the day groups and shows it only there', async () => {
    const briefing: AppNotification = {
      id: 'n-brief',
      type: 'ANNOUNCEMENT',
      priority: 'IMPORTANT',
      title: 'Safety briefing at 07:00',
      body: 'At the yard, before the crews leave.',
      createdAt: new Date(2026, 10, 29, 16, 0).toISOString(),
      pinnedUntil: new Date(2026, 10, 30, 16, 0).toISOString(),
      params: {},
      target: { screen: 'ANNOUNCEMENT', id: LEAVE_ID },
    };
    const server = installFetch({
      'GET /api/v1/me/notifications': (request) =>
        jsonResponse(
          200,
          new URL(request.url).searchParams.get('pinned') === 'true'
            ? page([briefing])
            : page([...items.filter((n) => n.id !== 'n2'), briefing]),
        ),
    });
    await renderScreen(<NotificationCentreScreen />);

    const pinned = await screen.findByTestId('notifications-pinned');
    expect(within(pinned).getByText('Safety briefing at 07:00')).toBeTruthy();
    expect(screen.getAllByText('Safety briefing at 07:00')).toHaveLength(1);
    expect(
      within(screen.getByTestId('notifications-yesterday')).queryByText('Safety briefing at 07:00'),
    ).toBeNull();
    const headings = screen
      .getAllByText(/^(Pinned|Today · 1 new|Yesterday)$/)
      .map((node) => node.props.children);
    expect(headings).toEqual(['Pinned', 'Today · 1 new', 'Yesterday']);
    expect(server.calls.some((call) => new URL(call.url).searchParams.get('pinned') === 'true')).toBe(true);
  });

  it('lets a pin run out: the announcement goes back to its day and the Pinned group disappears', async () => {
    const expired: AppNotification = {
      id: 'n-brief',
      type: 'ANNOUNCEMENT',
      priority: 'IMPORTANT',
      title: 'Safety briefing at 07:00',
      createdAt: new Date(2026, 10, 29, 8, 0).toISOString(),
      pinnedUntil: new Date(2026, 10, 30, 8, 0).toISOString(),
      readAt: new Date(2026, 10, 29, 9, 0).toISOString(),
      params: {},
      target: { screen: 'ANNOUNCEMENT', id: LEAVE_ID },
    };
    installFetch({
      'GET /api/v1/me/notifications': (request) =>
        jsonResponse(
          200,
          new URL(request.url).searchParams.get('pinned') === 'true'
            ? page([])
            : page([...items.filter((n) => n.id === 'n1'), expired]),
        ),
    });
    await renderScreen(<NotificationCentreScreen />);

    expect(
      await within(await screen.findByTestId('notifications-yesterday')).findByText(
        'Safety briefing at 07:00',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('notifications-pinned')).toBeNull();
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

  it('shows the refresh spinner only for a pull, not while the list refreshes in the background', async () => {
    const waiting: ((response: Response) => void)[] = [];
    let hold = false;
    installFetch({
      'GET /api/v1/me/notifications': () =>
        hold ? new Promise<Response>((resolve) => waiting.push(resolve)) : jsonResponse(200, page(items)),
    });
    const { client } = await renderScreen(<NotificationCentreScreen />);
    await screen.findByText('Today · 2 new');
    // The screen's scroll view holds the RefreshControl.
    const refreshControl = () =>
      screen.container.queryAll((node) => node.props.refreshControl != null)[0]?.props.refreshControl.props;
    const answerAll = () => waiting.splice(0).forEach((answer) => answer(jsonResponse(200, page(items))));

    // A refetch the user did not ask for (opening the screen again, a push, back from the background).
    hold = true;
    await act(async () => void client.refetchQueries());
    await waitFor(() => expect(waiting.length).toBeGreaterThan(0));
    expect(refreshControl().refreshing).toBe(false);
    await act(async () => answerAll());

    // A pull shows the spinner until the list and the pinned group have both reloaded.
    await act(async () => refreshControl().onRefresh());
    await waitFor(() => expect(waiting).toHaveLength(2));
    expect(refreshControl().refreshing).toBe(true);
    await act(async () => answerAll());
    await waitFor(() => expect(refreshControl().refreshing).toBe(false));
    expect(screen.getByText('Today · 2 new')).toBeTruthy();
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
