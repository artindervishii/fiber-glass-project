import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import { installFetch, jsonResponse, problemResponse } from '@/api/__tests__/testServer';
import { useToastStore } from '@/components';
import { clearTestClients, renderScreen } from '@/features/hours/__tests__/renderScreen';

import { ChangePasswordScreen } from '../ChangePasswordScreen';
import { serverPasswordMessage } from '../useChangePasswordForm';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: mockBack }),
}));
jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
}));
const mockSignOut = jest.fn();
const mockComplete = jest.fn();
jest.mock('../session', () => ({
  ...jest.requireActual('../session'),
  signOut: (...args: unknown[]) => mockSignOut(...args),
  completePasswordChange: () => mockComplete(),
}));

const POLICY = { minLength: 12, maxLength: 64, resetLinkValidMinutes: 60 };
const CHANGE = 'POST /api/v1/auth/password';
const HINT = '12 to 64 characters. Avoid common words, your name and your employee ID.';

function fieldProblem(field: string, code: string) {
  return jsonResponse(400, {
    type: 'about:blank',
    title: 'VALIDATION_FAILED',
    status: 400,
    code: 'VALIDATION_FAILED',
    reference: 'REF-1',
    fieldErrors: [{ field, code }],
  });
}

async function fillAndSave(current: string, next: string, currentLabel = 'Temporary password') {
  await fireEvent.changeText(screen.getByLabelText(currentLabel), current);
  await fireEvent.changeText(screen.getByLabelText('New password'), next);
  await fireEvent.changeText(screen.getByLabelText('Repeat new password'), next);
  await fireEvent.press(screen.getByRole('button', { name: 'Save password' }));
}

function fieldValues(currentLabel = 'Temporary password') {
  return [currentLabel, 'New password', 'Repeat new password'].map(
    (label) => screen.getByLabelText(label).props.value as string,
  );
}

beforeEach(() => {
  mockBack.mockReset();
  mockSignOut.mockReset().mockResolvedValue(undefined);
  mockComplete.mockReset().mockResolvedValue('signedIn');
});
afterEach(() => clearTestClients());

describe('change password, forced', () => {
  it('takes the length rules from the company policy', async () => {
    const server = installFetch({ 'GET /api/v1/auth/password/policy': () => jsonResponse(200, POLICY) });
    await renderScreen(<ChangePasswordScreen />);
    expect(await screen.findByText(HINT)).toBeTruthy();

    await fillAndSave('Tmp-4821-xq', 'ten-chars!');

    expect(await screen.findByText('Use at least 12 characters.')).toBeTruthy();
    expect(server.count(CHANGE)).toBe(0);
  });

  it('explains a guessable password and empties every password field', async () => {
    const server = installFetch({
      'GET /api/v1/auth/password/policy': () => jsonResponse(200, POLICY),
      [CHANGE]: () => fieldProblem('newPassword', 'INVALID'),
    });
    await renderScreen(<ChangePasswordScreen />);
    await screen.findByText(HINT);

    await fillAndSave('Tmp-4821-xq', 'Fiberglass2026!');

    expect(
      await screen.findByText(
        'This password is easy to guess. Avoid common words, your name, your employee ID and runs like 1234.',
      ),
    ).toBeTruthy();
    expect(await server.calls.find((c) => c.method === 'POST')?.json()).toEqual({
      currentPassword: 'Tmp-4821-xq',
      newPassword: 'Fiberglass2026!',
    });
    expect(fieldValues()).toEqual(['', '', '']);
    expect(mockComplete).not.toHaveBeenCalled();
  });

  it.each([
    ['currentPassword', 'INVALID', 'That is not the temporary password.'],
    ['newPassword', 'NOT_ALLOWED', 'Choose a password different from the temporary one.'],
    ['newPassword', 'TOO_LONG', 'This password is too long. Use fewer characters.'],
    ['newPassword', 'TOO_SHORT', 'Use at least 12 characters.'],
  ])('shows the server’s %s %s as its own message', async (field, code, text) => {
    installFetch({
      'GET /api/v1/auth/password/policy': () => jsonResponse(200, POLICY),
      [CHANGE]: () => fieldProblem(field, code),
    });
    await renderScreen(<ChangePasswordScreen />);
    await screen.findByText(HINT);

    await fillAndSave('Tmp-4821-xq', 'Kabelzug-am-Graben-7');

    expect(await screen.findByText(text)).toBeTruthy();
  });

  it('ends the session with a message when the temporary password has expired', async () => {
    installFetch({
      'GET /api/v1/auth/password/policy': () => jsonResponse(200, POLICY),
      [CHANGE]: () => problemResponse(403, 'AUTH_TEMPORARY_PASSWORD_EXPIRED'),
    });
    await renderScreen(<ChangePasswordScreen />);
    await screen.findByText(HINT);

    await fillAndSave('Tmp-4821-xq', 'Kabelzug-am-Graben-7');

    await waitFor(() => expect(mockSignOut).toHaveBeenCalledWith({ reason: 'temporaryPasswordExpired' }));
    expect(mockComplete).not.toHaveBeenCalled();
  });

  it('opens the app through the session check, and offers to continue when the server was out of reach', async () => {
    installFetch({
      'GET /api/v1/auth/password/policy': () => jsonResponse(200, POLICY),
      [CHANGE]: () => jsonResponse(204, undefined),
    });
    mockComplete.mockResolvedValueOnce('retry').mockResolvedValueOnce('signedIn');
    await renderScreen(<ChangePasswordScreen />);
    await screen.findByText(HINT);

    await fillAndSave('Tmp-4821-xq', 'Kabelzug-am-Graben-7');

    expect(await screen.findByText('Your new password is saved')).toBeTruthy();
    expect(mockComplete).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(mockComplete).toHaveBeenCalledTimes(2));
  });

  it('works with the fallback rules when the policy cannot be loaded', async () => {
    installFetch({
      'GET /api/v1/auth/password/policy': () => {
        throw new TypeError('Network request failed');
      },
    });
    await renderScreen(<ChangePasswordScreen />);

    expect(
      await screen.findByText('8 to 64 characters. Avoid common words, your name and your employee ID.'),
    ).toBeTruthy();
  });

  it('keeps the Android back button from leaving the forced change', async () => {
    installFetch({ 'GET /api/v1/auth/password/policy': () => jsonResponse(200, POLICY) });
    const listen = jest.spyOn(BackHandler, 'addEventListener');
    await renderScreen(<ChangePasswordScreen />);

    const call = listen.mock.calls.find(([event]) => event === 'hardwareBackPress');
    const onBack = call?.[1] as (() => boolean | null | undefined) | undefined;
    expect(onBack?.()).toBe(true);
    listen.mockRestore();
  });
});

describe('change password, from Profile', () => {
  it('uses the own-password wording and goes back with a confirmation', async () => {
    installFetch({
      'GET /api/v1/auth/password/policy': () => jsonResponse(200, POLICY),
      [CHANGE]: () => jsonResponse(204, undefined),
    });
    const listen = jest.spyOn(BackHandler, 'addEventListener');
    await renderScreen(<ChangePasswordScreen mode="voluntary" />);
    await screen.findByText(HINT);
    expect(listen.mock.calls.some(([event]) => event === 'hardwareBackPress')).toBe(false);
    listen.mockRestore();

    await fillAndSave('Old-Kabel-Passwort-1', 'Kabelzug-am-Graben-7', 'Current password');

    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1));
    expect(useToastStore.getState().current?.message).toBe('Password changed');
    expect(mockComplete).not.toHaveBeenCalled();
  });

  it('says when the current password is wrong', async () => {
    installFetch({
      'GET /api/v1/auth/password/policy': () => jsonResponse(200, POLICY),
      [CHANGE]: () => fieldProblem('currentPassword', 'INVALID'),
    });
    await renderScreen(<ChangePasswordScreen mode="voluntary" />);
    await screen.findByText(HINT);

    await fillAndSave('Wrong-Passwort-11', 'Kabelzug-am-Graben-7', 'Current password');

    expect(await screen.findByText('That is not your current password.')).toBeTruthy();
    expect(fieldValues('Current password')).toEqual(['', '', '']);
    expect(mockBack).not.toHaveBeenCalled();
  });
});

describe('server field codes', () => {
  it('maps each password rule to its message and leaves unknown codes generic', () => {
    expect(serverPasswordMessage('newPassword', 'INVALID')).toBe('guessable');
    expect(serverPasswordMessage('newPassword', 'TOO_LONG')).toBe('tooLongServer');
    expect(serverPasswordMessage('newPassword', 'NOT_ALLOWED')).toBe('sameAsCurrent');
    expect(serverPasswordMessage('currentPassword', 'INVALID')).toBe('currentWrong');
    expect(serverPasswordMessage('newPassword', 'SOMETHING_NEW')).toBeNull();
  });
});
