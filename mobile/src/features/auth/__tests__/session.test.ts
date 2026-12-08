import * as SecureStore from 'expo-secure-store';
import Storage from 'expo-sqlite/kv-store';

import { queryClient } from '@/api';
import { authResponse, installFetch, jsonResponse, problemResponse } from '@/api/__tests__/testServer';

import {
  bootSession,
  completePasswordChange,
  onSignedIn,
  onSignedOut,
  resetSessionForTests,
  setBiometricUnlockEnabled,
  signIn,
  signOut,
  useSessionStore,
} from '../session';

jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
}));

const secure = SecureStore as unknown as {
  __reset: () => void;
  getItemAsync: (k: string) => Promise<string | null>;
};
const cachedUser = { id: 'user-1', employeeId: 'emp-1', displayName: 'Arben Krasniqi', language: 'en' };

async function seedSession() {
  await SecureStore.setItemAsync('auth.refreshToken', 'refresh-1');
  await SecureStore.setItemAsync('auth.refreshTokenExpiresAt', '2026-12-29T00:00:00Z');
  await SecureStore.setItemAsync('auth.user', JSON.stringify(cachedUser));
}

beforeEach(() => {
  secure.__reset();
  (Storage as unknown as { clearSync: () => void }).clearSync();
  resetSessionForTests();
  queryClient.clear();
});

describe('bootSession', () => {
  it('shows login when there is no stored session', async () => {
    installFetch({});
    await expect(bootSession()).resolves.toBe('signedOut');
    expect(useSessionStore.getState().signedOutReason).toBeNull();
  });

  it('refreshes online and keeps the rotated refresh token', async () => {
    await seedSession();
    const server = installFetch({ 'POST /api/v1/auth/refresh': () => jsonResponse(200, authResponse()) });
    const signedIn = jest.fn();
    onSignedIn(signedIn);

    await expect(bootSession()).resolves.toBe('signedIn');

    const body = (await server.calls[0]?.json()) as { refreshToken: string; deviceId: string };
    expect(body.refreshToken).toBe('refresh-1');
    expect(body.deviceId).toEqual(expect.any(String));
    expect(await secure.getItemAsync('auth.refreshToken')).toBe('refresh-2');
    expect(useSessionStore.getState().accessToken).toEqual(expect.any(String));
    expect(signedIn).toHaveBeenCalledWith(cachedUser);
  });

  it('lets the previous user in offline with the cached profile', async () => {
    await seedSession();
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;

    await expect(bootSession()).resolves.toBe('signedIn');
    const state = useSessionStore.getState();
    expect(state.user).toEqual(cachedUser);
    expect(state.accessToken).toBeNull();
    expect(await secure.getItemAsync('auth.refreshToken')).toBe('refresh-1');
  });

  it('ends the session when the refresh token is rejected', async () => {
    await seedSession();
    installFetch({ 'POST /api/v1/auth/refresh': () => problemResponse(401, 'AUTH_REFRESH_INVALID') });
    const signedOut = jest.fn();
    onSignedOut(signedOut);

    await expect(bootSession()).resolves.toBe('signedOut');
    expect(useSessionStore.getState().signedOutReason).toBe('expired');
    expect(await secure.getItemAsync('auth.refreshToken')).toBeNull();
    expect(await secure.getItemAsync('auth.user')).toBeNull();
    expect(signedOut).toHaveBeenCalledWith({ userId: null, reason: 'expired' });
  });

  it('asks for the password change after an admin reset', async () => {
    await seedSession();
    installFetch({
      'POST /api/v1/auth/refresh': () => jsonResponse(200, authResponse({ mustChangePassword: true })),
    });
    await expect(bootSession()).resolves.toBe('mustChangePassword');
  });

  it('requires biometric unlock when the user opted in', async () => {
    await seedSession();
    setBiometricUnlockEnabled(true);
    installFetch({ 'POST /api/v1/auth/refresh': () => jsonResponse(200, authResponse()) });
    await expect(bootSession()).resolves.toBe('locked');
  });
});

describe('signIn', () => {
  it('stores the refresh token securely and keeps the access token in memory only', async () => {
    const server = installFetch({ 'POST /api/v1/auth/login': () => jsonResponse(200, authResponse()) });

    await expect(signIn({ login: '  FG-2041 ', password: 'secret' })).resolves.toBe('signedIn');

    const body = (await server.calls[0]?.json()) as Record<string, string>;
    expect(body).toMatchObject({ login: 'FG-2041', password: 'secret' });
    expect(body.deviceId).toEqual(expect.any(String));
    expect(await secure.getItemAsync('auth.refreshToken')).toBe('refresh-2');
    const stored = await Promise.all(
      ['auth.refreshToken', 'auth.refreshTokenExpiresAt', 'auth.user', 'device.id'].map((k) =>
        secure.getItemAsync(k),
      ),
    );
    expect(stored.join()).not.toContain(useSessionStore.getState().accessToken);
  });

  it('keeps the same device ID across sign-ins', async () => {
    const server = installFetch({ 'POST /api/v1/auth/login': () => jsonResponse(200, authResponse()) });
    await signIn({ login: 'a', password: 'b' });
    await signIn({ login: 'a', password: 'b' });
    const ids = await Promise.all(
      server.calls.map(async (c) => ((await c.json()) as { deviceId: string }).deviceId),
    );
    expect(ids[0]).toBe(ids[1]);
  });

  it('throws a typed error for wrong credentials', async () => {
    installFetch({ 'POST /api/v1/auth/login': () => problemResponse(401, 'AUTH_INVALID_CREDENTIALS') });
    await expect(signIn({ login: 'a', password: 'b' })).rejects.toMatchObject({
      code: 'AUTH_INVALID_CREDENTIALS',
    });
    expect(useSessionStore.getState().status).toBe('booting');
  });
});

describe('forced password change', () => {
  async function signInWithTemporaryPassword(refresh: () => Response | Promise<Response>) {
    const server = installFetch({
      'POST /api/v1/auth/login': () => jsonResponse(200, authResponse({ mustChangePassword: true })),
      'POST /api/v1/auth/refresh': refresh,
      'POST /api/v1/auth/logout': () => jsonResponse(204, undefined),
    });
    await expect(signIn({ login: 'FG-2041', password: 'temporary' })).resolves.toBe('mustChangePassword');
    return server;
  }

  it('opens the app only after a refresh without the forced change', async () => {
    const server = await signInWithTemporaryPassword(() =>
      jsonResponse(200, authResponse({ refreshToken: 'refresh-3' })),
    );

    await expect(completePasswordChange()).resolves.toBe('signedIn');

    expect(server.count('POST /api/v1/auth/refresh')).toBe(1);
    expect(useSessionStore.getState().status).toBe('signedIn');
    expect(await secure.getItemAsync('auth.refreshToken')).toBe('refresh-3');
  });

  it('signs out with a message when the server still asks for a change', async () => {
    const signedOut = jest.fn();
    onSignedOut(signedOut);
    const server = await signInWithTemporaryPassword(() =>
      jsonResponse(200, authResponse({ refreshToken: 'refresh-3', mustChangePassword: true })),
    );

    await expect(completePasswordChange()).resolves.toBe('signedOut');

    const state = useSessionStore.getState();
    expect(state.status).toBe('signedOut');
    expect(state.signedOutReason).toBe('passwordChanged');
    // The session that is still restricted is revoked on the server, not just dropped.
    expect(server.count('POST /api/v1/auth/logout')).toBe(1);
    expect(await secure.getItemAsync('auth.refreshToken')).toBeNull();
    expect(signedOut).toHaveBeenCalledWith({ userId: 'user-1', reason: 'passwordChanged' });
  });

  it('signs out with a message when the server ends the session after the change', async () => {
    const server = await signInWithTemporaryPassword(() => problemResponse(401, 'AUTH_REFRESH_INVALID'));

    await expect(completePasswordChange()).resolves.toBe('signedOut');

    expect(useSessionStore.getState()).toMatchObject({
      status: 'signedOut',
      signedOutReason: 'passwordChanged',
    });
    expect(server.count('POST /api/v1/auth/logout')).toBe(0);
  });

  it('stays on the change screen when the server cannot be reached, and opens the app on retry', async () => {
    let online = false;
    await signInWithTemporaryPassword(() => {
      if (!online) throw new TypeError('Network request failed');
      return jsonResponse(200, authResponse({ refreshToken: 'refresh-3' }));
    });

    await expect(completePasswordChange()).resolves.toBe('retry');
    expect(useSessionStore.getState()).toMatchObject({ status: 'mustChangePassword', accessToken: null });
    expect(await secure.getItemAsync('auth.refreshToken')).toBe('refresh-2');

    online = true;
    await expect(completePasswordChange()).resolves.toBe('signedIn');
    expect(useSessionStore.getState().status).toBe('signedIn');
  });
});

describe('signOut', () => {
  it('revokes on the server, clears tokens and caches, and keeps local attendance data', async () => {
    const server = installFetch({
      'POST /api/v1/auth/login': () => jsonResponse(200, authResponse()),
      'POST /api/v1/auth/logout': () => jsonResponse(204, undefined),
    });
    await signIn({ login: 'a', password: 'b' });
    Storage.setItemSync('attendance.outbox.marker', 'unsynced-events');
    queryClient.setQueryData(['me'], { name: 'Arben' });
    const signedOut = jest.fn();
    onSignedOut(signedOut);

    await signOut();

    expect(server.count('POST /api/v1/auth/logout')).toBe(1);
    expect(await secure.getItemAsync('auth.refreshToken')).toBeNull();
    expect(await secure.getItemAsync('auth.user')).toBeNull();
    expect(await secure.getItemAsync('device.id')).toEqual(expect.any(String));
    expect(queryClient.getQueryData(['me'])).toBeUndefined();
    expect(Storage.getItemSync('attendance.outbox.marker')).toBe('unsynced-events');
    expect(useSessionStore.getState()).toMatchObject({ status: 'signedOut', accessToken: null, user: null });
    expect(signedOut).toHaveBeenCalledWith({ userId: 'user-1', reason: 'loggedOut' });
  });

  it('still signs out locally when offline', async () => {
    installFetch({ 'POST /api/v1/auth/login': () => jsonResponse(200, authResponse()) });
    await signIn({ login: 'a', password: 'b' });
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;

    await signOut();
    expect(useSessionStore.getState().status).toBe('signedOut');
    expect(await secure.getItemAsync('auth.refreshToken')).toBeNull();
  });
});
