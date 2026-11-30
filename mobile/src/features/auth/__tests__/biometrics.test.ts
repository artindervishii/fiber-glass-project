import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import Storage from 'expo-sqlite/kv-store';

import { queryClient } from '@/api';
import { authResponse, installFetch, jsonResponse } from '@/api/__tests__/testServer';

import { authenticateWithBiometrics, getBiometricKind } from '../biometrics';
import {
  isBiometricUnlockEnabled,
  lockSession,
  onSignedOut,
  resetSessionForTests,
  setBiometricUnlockEnabled,
  signIn,
  unlockSession,
  useSessionStore,
} from '../session';
import { LOCK_AFTER_BACKGROUND_MS, shouldLockOnReturn } from '../useAutoLock';

jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
  MOCKS_ENABLED: false,
}));

jest.mock('expo-local-authentication', () => ({
  __esModule: true,
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2 },
  hasHardwareAsync: jest.fn(async () => true),
  isEnrolledAsync: jest.fn(async () => true),
  supportedAuthenticationTypesAsync: jest.fn(async () => [1]),
  authenticateAsync: jest.fn(async () => ({ success: true })),
  cancelAuthenticate: jest.fn(async () => undefined),
}));

const local = LocalAuthentication as jest.Mocked<typeof LocalAuthentication>;

beforeEach(() => {
  (SecureStore as unknown as { __reset: () => void }).__reset();
  (Storage as unknown as { clearSync: () => void }).clearSync();
  resetSessionForTests();
  setBiometricUnlockEnabled(false);
  queryClient.clear();
});

describe('biometric availability', () => {
  it('reports the enrolled biometric', async () => {
    await expect(getBiometricKind()).resolves.toBe('fingerprint');
    local.supportedAuthenticationTypesAsync.mockResolvedValueOnce([2]);
    await expect(getBiometricKind()).resolves.toBe('face');
  });

  it('reports none without enrolment', async () => {
    local.isEnrolledAsync.mockResolvedValueOnce(false);
    await expect(getBiometricKind()).resolves.toBe('none');
  });

  it('never falls back to the device PIN', async () => {
    await authenticateWithBiometrics('Unlock', 'Use password instead');
    expect(local.authenticateAsync).toHaveBeenLastCalledWith(
      expect.objectContaining({ disableDeviceFallback: true, cancelLabel: 'Use password instead' }),
    );
  });
});

describe('locking', () => {
  async function signedIn() {
    installFetch({ 'POST /api/v1/auth/login': () => jsonResponse(200, authResponse()) });
    await signIn({ login: 'FG-2041', password: 'fiberglass-dev' });
  }

  it('locks only when biometric unlock is on', async () => {
    await signedIn();
    lockSession();
    expect(useSessionStore.getState().status).toBe('signedIn');

    setBiometricUnlockEnabled(true);
    expect(isBiometricUnlockEnabled()).toBe(true);
    lockSession();
    expect(useSessionStore.getState().status).toBe('locked');
    unlockSession();
    expect(useSessionStore.getState().status).toBe('signedIn');
  });

  it('locks again after five minutes in the background', () => {
    const now = 1_000_000;
    expect(shouldLockOnReturn(null, now)).toBe(false);
    expect(shouldLockOnReturn(now - LOCK_AFTER_BACKGROUND_MS + 1, now)).toBe(false);
    expect(shouldLockOnReturn(now - LOCK_AFTER_BACKGROUND_MS, now)).toBe(true);
  });

  it('clears the previous user when someone else signs in from the unlock screen', async () => {
    await signedIn();
    setBiometricUnlockEnabled(true);
    lockSession();
    queryClient.setQueryData(['me', 'user-1'], { displayName: 'Arben Krasniqi' });
    const signedOut = jest.fn();
    onSignedOut(signedOut);

    const other = authResponse();
    other.user = { id: 'user-2', employeeId: 'emp-2', displayName: 'Lena Schulz', language: 'en' };
    installFetch({ 'POST /api/v1/auth/login': () => jsonResponse(200, other) });
    await signIn({ login: 'FG-2043', password: 'fiberglass-dev' });

    expect(queryClient.getQueryData(['me', 'user-1'])).toBeUndefined();
    expect(signedOut).toHaveBeenCalledWith({ userId: 'user-1', reason: 'loggedOut' });
    expect(useSessionStore.getState()).toMatchObject({ status: 'signedIn', user: { id: 'user-2' } });
  });
});
