import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { installFetch, jsonResponse, problemResponse } from '@/api/__tests__/testServer';

import { profileKeys, useUpdatePreferences } from '../api';
import type { MyProfile } from '../types';
import { profileFixture } from './fixtures';

jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
  MOCKS_ENABLED: false,
}));
jest.mock('@/features/auth', () => ({
  ...jest.requireActual('@/features/auth'),
  useCurrentUser: () => ({ id: 'user-1', displayName: 'Arben Krasniqi', language: 'en' }),
}));

const clients: QueryClient[] = [];
afterEach(() => clients.splice(0).forEach((client) => client.clear()));

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
  clients.push(client);
  client.setQueryData(profileKeys.me('user-1'), profileFixture());
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

const read = (client: QueryClient) => client.getQueryData<MyProfile>(profileKeys.me('user-1'));

describe('useUpdatePreferences', () => {
  it('sends both fields and keeps the saved answer', async () => {
    const server = installFetch({
      'PUT /api/v1/me/preferences': async (request) => jsonResponse(200, await request.json()),
    });
    const { client, wrapper } = setup();
    const { result } = await renderHook(() => useUpdatePreferences(), { wrapper });
    const next = { ...profileFixture().notificationPreferences, companyNews: false };

    await act(async () => {
      await result.current.mutateAsync({ notificationPreferences: next });
    });

    const body = (await server.calls[0]?.json()) as { language: string; notificationPreferences: unknown };
    expect(body).toEqual({ language: 'en', notificationPreferences: next });
    expect(read(client)?.notificationPreferences.companyNews).toBe(false);
  });

  it('shows the change at once and rolls it back when saving fails', async () => {
    let fail: (response: Response) => void = () => undefined;
    installFetch({
      'PUT /api/v1/me/preferences': () => new Promise<Response>((resolve) => (fail = resolve)),
    });
    const { client, wrapper } = setup();
    const { result } = await renderHook(() => useUpdatePreferences(), { wrapper });
    const quiet = { ...profileFixture().notificationPreferences.quietHours, enabled: true };

    act(() => {
      result.current.mutate({
        notificationPreferences: { ...profileFixture().notificationPreferences, quietHours: quiet },
      });
    });
    await waitFor(() => expect(read(client)?.notificationPreferences.quietHours.enabled).toBe(true));

    await act(async () => fail(problemResponse(500, 'INTERNAL_ERROR')));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(read(client)?.notificationPreferences.quietHours.enabled).toBe(false);
  });
});
