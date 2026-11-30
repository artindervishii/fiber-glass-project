import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ApiError } from '@/api';
import { renderWithProviders } from '@/components/__tests__/renderWithProviders';

import { LoginScreen } from '../LoginScreen';
import { isValidLogin, loginSchema } from '../useLoginForm';

const mockSignIn = jest.fn();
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
  beforeEach(() => mockSignIn.mockReset());

  it('validates on submit without calling the server', async () => {
    await renderWithProviders(<LoginScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter your employee ID or email.')).toBeTruthy();
    expect(screen.getByText('Enter your password.')).toBeTruthy();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('shows the format error after leaving the field', async () => {
    await renderWithProviders(<LoginScreen />);

    const field = screen.getByLabelText('Employee ID or email');
    await fireEvent.changeText(field, 'arben.krasniqi@');
    expect(screen.queryByText('Enter a valid email or employee ID, e.g. FG-2041.')).toBeNull();
    await fireEvent(field, 'blur');

    expect(await screen.findByText('Enter a valid email or employee ID, e.g. FG-2041.')).toBeTruthy();
  });

  it('shows wrong credentials with the attempts left and keeps what was typed', async () => {
    mockSignIn.mockRejectedValue(
      new ApiError({ kind: 'http', status: 401, code: 'AUTH_INVALID_CREDENTIALS', remainingAttempts: 3 }),
    );
    await renderWithProviders(<LoginScreen />);

    await fireEvent.changeText(screen.getByLabelText('Employee ID or email'), 'FG-2041');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'wrong-password');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(screen.getByText('ID or password is incorrect')).toBeTruthy());
    expect(screen.getByText('Check your details and try again. 3 attempts left.')).toBeTruthy();
    expect(mockSignIn).toHaveBeenCalledWith({ login: 'FG-2041', password: 'wrong-password' });
    expect(screen.getByLabelText('Employee ID or email').props.value).toBe('FG-2041');
    expect(screen.getByLabelText('Password').props.value).toBe('wrong-password');
  });
});
