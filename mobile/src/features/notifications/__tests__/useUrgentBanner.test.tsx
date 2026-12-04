import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { installFetch, jsonResponse } from '@/api/__tests__/testServer';
import { clearTestClients, testQueryClient } from '@/features/hours/__tests__/renderScreen';

import type { AppNotification } from '../types';
import { useUrgentBanner } from '../useUrgentBanner';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
}));

const GAS_LEAK = '5b0c1d2e-3f4a-4b5c-9d6e-7f8091a2b3c4';
const ROAD_CLOSED = '6c1d2e3f-4a5b-4c6d-8e7f-8091a2b3c4d5';

const urgent = (id: string, announcementId: string, createdAt: string): AppNotification => ({
  id,
  type: 'ANNOUNCEMENT',
  priority: 'URGENT',
  title: id === 'n-gas' ? 'Gas leak at Lot 4' : 'Road closed at the yard',
  createdAt,
  params: {},
  target: { screen: 'ANNOUNCEMENT', id: announcementId },
});

const page = (items: AppNotification[]) => ({
  items,
  page: 0,
  size: 20,
  totalItems: items.length,
  totalPages: 1,
});

function wrapperFor() {
  const client = testQueryClient();
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }
  return Wrapper;
}

beforeEach(() => mockPush.mockReset());
afterEach(() => clearTestClients());

describe('useUrgentBanner (Home)', () => {
  it('asks for unread Urgent ones and shows the newest with the count of the others', async () => {
    const server = installFetch({
      'GET /api/v1/me/notifications': () =>
        jsonResponse(
          200,
          page([
            urgent('n-gas', GAS_LEAK, '2026-12-04T09:30:00Z'),
            urgent('n-road', ROAD_CLOSED, '2026-12-04T07:00:00Z'),
          ]),
        ),
    });
    const { result } = await renderHook(() => useUrgentBanner(), { wrapper: wrapperFor() });

    await waitFor(() => expect(result.current?.latest.id).toBe('n-gas'));
    expect(result.current?.more).toBe(1);
    const query = new URL(server.calls[0]?.url ?? '').searchParams;
    expect(query.get('unreadOnly')).toBe('true');
    expect(query.get('priority')).toBe('URGENT');
  });

  it('opens the announcement, and reading it takes it off the banner', async () => {
    const server = installFetch({
      'GET /api/v1/me/notifications': () =>
        jsonResponse(
          200,
          page([
            urgent('n-gas', GAS_LEAK, '2026-12-04T09:30:00Z'),
            urgent('n-road', ROAD_CLOSED, '2026-12-04T07:00:00Z'),
          ]),
        ),
      'POST /api/v1/me/notifications/n-gas/read': () => new Response(null, { status: 204 }),
      'POST /api/v1/me/notifications/n-road/read': () => new Response(null, { status: 204 }),
    });
    const { result } = await renderHook(() => useUrgentBanner(), { wrapper: wrapperFor() });
    await waitFor(() => expect(result.current?.latest.id).toBe('n-gas'));

    await act(async () => result.current?.open());
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/notifications/announcement/[id]',
      params: { id: GAS_LEAK },
    });
    await waitFor(() => expect(result.current?.latest.id).toBe('n-road'));
    expect(result.current?.more).toBe(0);
    expect(server.count('POST /api/v1/me/notifications/n-gas/read')).toBe(1);

    await act(async () => result.current?.open());
    await waitFor(() => expect(result.current).toBeNull());
    expect(server.count('POST /api/v1/me/notifications/n-road/read')).toBe(1);
  });

  it('shows nothing when no Urgent announcement is unread', async () => {
    const server = installFetch({ 'GET /api/v1/me/notifications': () => jsonResponse(200, page([])) });
    const { result } = await renderHook(() => useUrgentBanner(), { wrapper: wrapperFor() });
    await waitFor(() => expect(server.count('GET /api/v1/me/notifications')).toBe(1));
    expect(result.current).toBeNull();
  });
});
