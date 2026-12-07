import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ApiError } from '@/api';
import { installFetch, jsonResponse } from '@/api/__tests__/testServer';
import { clearTestClients, renderScreen } from '@/features/hours/__tests__/renderScreen';

import { LoginScreen } from '../LoginScreen';
import { resetSessionForTests, useSessionStore } from '../session';
import { isValidLogin, loginSchema } from '../useLoginForm';

const mockSignIn = jest.fn();
jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
}));
jest.mock('../session', () => ({
  ...jest.requireActual('../session'),
  signIn: (...args: unknown[]) => mockSignIn(...args),
}));

describe('login validation', () => {
  it('accepts employee numbers and emails', () => {
    expect(isValidLogin('FG-2041')).toBe(true);
    expect(isValidLogin('  arben.krasniqi@fiberglass-aa.de ')).toBe(true);
  });

  it('rejects incomplete values', () => {
    expect(isValidLogin('arben.krasniqi@')).toBe(false);
    expect(isValidLogin('FG')).toBe(false);
    expect(loginSchema.safeParse({ login: '', password: '' }).success).toBe(false);
  });
});

describe('LoginScreen', () => {
  beforeEach(() => {
    mockSignIn.mockReset();
    resetSessionForTests();
  });
  afterEach(() => clearTestClients());

  it('validates on submit without calling the server', async () => {
    await renderScreen(<LoginScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter your employee ID or email.')).toBeTruthy();
    expect(screen.getByText('Enter your password.')).toBeTruthy();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('shows the format error after leaving the field', async () => {
    await renderScreen(<LoginScreen />);

    const field = screen.getByLabelText('Employee ID or email');
    await fireEvent.changeText(field, 'arben.krasniqi@');
    expect(screen.queryByText('Enter a valid email or employee ID, e.g. FG-2041.')).toBeNull();
    await fireEvent(field, 'blur');

    expect(await screen.findByText('Enter a valid email or employee ID, e.g. FG-2041.')).toBeTruthy();
  });

  it('shows wrong credentials with the attempts left, keeps the ID and empties the password', async () => {
    mockSignIn.mockRejectedValue(
      new ApiError({ kind: 'http', status: 401, code: 'AUTH_INVALID_CREDENTIALS', remainingAttempts: 3 }),
    );
    await renderScreen(<LoginScreen />);

    await fireEvent.changeText(screen.getByLabelText('Employee ID or email'), 'FG-2041');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'wrong-password');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(screen.getByText('ID or password is incorrect')).toBeTruthy());
    expect(screen.getByText('Check your details and try again. 3 attempts left.')).toBeTruthy();
    expect(mockSignIn).toHaveBeenCalledWith({ login: 'FG-2041', password: 'wrong-password' });
    expect(screen.getByLabelText('Employee ID or email').props.value).toBe('FG-2041');
    expect(screen.getByLabelText('Password').props.value).toBe('');
  });

  it('tells the person to ask for a new temporary password when theirs has expired', async () => {
    mockSignIn.mockRejectedValue(
      new ApiError({ kind: 'http', status: 403, code: 'AUTH_TEMPORARY_PASSWORD_EXPIRED' }),
    );
    await renderScreen(<LoginScreen />);

    await fireEvent.changeText(screen.getByLabelText('Employee ID or email'), 'FG-3101');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'Tmp-4821-xq');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Temporary password expired')).toBeTruthy();
    expect(
      screen.getByText('Your temporary password has expired. Ask your administrator for a new one.'),
    ).toBeTruthy();
  });

  it.each([
    ['temporaryPasswordExpired', 'Temporary password expired'],
    ['passwordChanged', 'Password changed'],
  ] as const)('explains why the session ended (%s)', async (reason, title) => {
    useSessionStore.setState({ status: 'signedOut', signedOutReason: reason });
    await renderScreen(<LoginScreen />);

    expect(screen.getByText(title)).toBeTruthy();
  });

  it('opens "Forgot password?" with the ID already typed', async () => {
    installFetch({
      'GET /api/v1/auth/password/policy': () =>
        jsonResponse(200, { minLength: 8, maxLength: 64, resetLinkValidMinutes: 60 }),
    });
    await renderScreen(<LoginScreen />);

    await fireEvent.changeText(screen.getByLabelText('Employee ID or email'), ' FG-2041 ');
    await fireEvent.press(screen.getByRole('button', { name: 'Forgot password?' }));

    expect(await screen.findByText('Reset your password')).toBeTruthy();
    await waitFor(() =>
      expect(screen.getAllByLabelText('Employee ID or email').map((f) => f.props.value)).toContain('FG-2041'),
    );
    expect(screen.getByRole('button', { name: 'Send link' })).toBeTruthy();
  });
});
