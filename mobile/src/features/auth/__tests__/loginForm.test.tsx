import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { DeviceEventEmitter, Dimensions, Keyboard } from 'react-native';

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

  it('folds the logo away while the keyboard is open, for screen readers too', async () => {
    await renderScreen(<LoginScreen />);
    const hidden = () =>
      screen.getByTestId('login-hero', { includeHiddenElements: true }).props.importantForAccessibility;
    expect(hidden()).toBe('auto');

    await act(async () => {
      DeviceEventEmitter.emit('keyboardWillShow', { endCoordinates: { screenY: 341, height: 299 } });
    });
    expect(hidden()).toBe('no-hide-descendants');

    await act(async () => {
      DeviceEventEmitter.emit('keyboardWillHide', { endCoordinates: { screenY: 640, height: 0 } });
    });
    expect(hidden()).toBe('auto');
  });

  it('draws the fibre strands behind the logo, untouchable and silent, and keeps them put while folded', async () => {
    await renderScreen(<LoginScreen />);
    const layout = (testID: string, y: number) =>
      fireEvent(screen.getByTestId(testID, { includeHiddenElements: true }), 'layout', {
        nativeEvent: { layout: { x: 0, y, width: 350, height: 100 } },
      });
    expect(screen.queryByTestId('sign-in-strands', { includeHiddenElements: true })).toBeNull();

    await layout('login-hero', 88);
    await layout('login-form', 182);
    const strands = () => screen.getByTestId('sign-in-strands', { includeHiddenElements: true });
    expect(strands().props).toMatchObject({
      pointerEvents: 'none',
      accessibilityElementsHidden: true,
      importantForAccessibility: 'no-hide-descendants',
    });
    // Test safe area top 50, plus the 8 px above the column: they end where the form begins.
    const width = Dimensions.get('window').width;
    expect(strands().props.style).toContainEqual({ width, height: 50 + 8 + 182 });

    // With the keyboard open the form moves up; the strands fade where they are instead of following it.
    await act(async () => {
      DeviceEventEmitter.emit('keyboardWillShow', { endCoordinates: { screenY: 341, height: 299 } });
    });
    await layout('login-form', 120);
    expect(strands().props.style).toContainEqual({ width, height: 50 + 8 + 182 });
  });

  it('closes the keyboard on "Sign in" so the result shows, with one tap', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await renderScreen(<LoginScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));

    expect(dismiss).toHaveBeenCalled();
    expect(await screen.findByText('Enter your employee ID or email.')).toBeTruthy();
    dismiss.mockRestore();
  });

  it('opens "Forgot password?" with the ID already typed', async () => {
    installFetch({
      'GET /api/v1/auth/password/policy': () =>
        jsonResponse(200, { minLength: 8, maxLength: 64, resetLinkValidMinutes: 60 }),
    });
    await renderScreen(<LoginScreen />);

    await fireEvent.changeText(screen.getByLabelText('Employee ID or email'), ' FG-2041 ');
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await fireEvent.press(screen.getByRole('button', { name: 'Forgot password?' }));

    // The keyboard closes first, so it doesn't cover the sheet.
    expect(dismiss).toHaveBeenCalled();
    dismiss.mockRestore();
    expect(await screen.findByText('Reset your password')).toBeTruthy();
    await waitFor(() =>
      expect(screen.getAllByLabelText('Employee ID or email').map((f) => f.props.value)).toContain('FG-2041'),
    );
    expect(screen.getByRole('button', { name: 'Send link' })).toBeTruthy();
  });
});
