import { act, fireEvent, screen, within } from '@testing-library/react-native';

import { renderWithProviders } from '@/components/__tests__/renderWithProviders';
import { setLogoutWarning } from '@/features/auth';

import { ProfileScreen } from '../ProfileScreen';
import { initials } from '../components/ProfileCard';
import { profileFixture } from './fixtures';

const mockPush = jest.fn();
const mockSignOut = jest.fn(async () => undefined);
const mockProfile = profileFixture();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));
jest.mock('../api', () => ({
  useMyProfile: () => ({
    data: mockProfile,
    isLoading: false,
    error: null,
    refetch: jest.fn(),
    isRefetching: false,
  }),
}));
// Work and safety has its own data and test (features/qualifications).
jest.mock('@/features/qualifications/ProfileWorkSection', () => ({ ProfileWorkSection: () => null }));
jest.mock('../useBiometricSetting', () => ({
  useBiometricSetting: () => ({
    available: true,
    kind: 'fingerprint',
    enabled: false,
    setEnabled: jest.fn(),
  }),
}));
jest.mock('@/features/auth', () => {
  const actual = jest.requireActual('@/features/auth');
  return {
    ...actual,
    signOut: () => mockSignOut(),
    useCurrentUser: () => ({ id: 'user-1', displayName: 'Arben Krasniqi', language: 'en' }),
  };
});

afterEach(() => {
  setLogoutWarning('sync', null);
  mockPush.mockReset();
  mockSignOut.mockClear();
});

describe('ProfileScreen', () => {
  it('shows the company-managed data read-only', async () => {
    await renderWithProviders(<ProfileScreen />);
    expect(screen.getByText('Arben Krasniqi')).toBeTruthy();
    expect(screen.getByText('Employee ID · FG-2041')).toBeTruthy();
    expect(screen.getByText('Crew 4 · Underground North')).toBeTruthy();
    expect(screen.getByText('Markus Vogel')).toBeTruthy();
    expect(screen.getByText('fiberglass-aa GmbH · Leipzig')).toBeTruthy();
    expect(screen.getByText('40:00 h per week · Mon – Fri')).toBeTruthy();
  });

  it('opens the settings screens', async () => {
    await renderWithProviders(<ProfileScreen />);
    await fireEvent.press(screen.getByTestId('profile-language'));
    await fireEvent.press(screen.getByTestId('profile-appearance'));
    await fireEvent.press(screen.getByTestId('profile-notifications'));
    expect(mockPush.mock.calls.map((call) => call[0])).toEqual([
      '/profile/language',
      '/profile/appearance',
      '/profile/notifications',
    ]);
  });

  it('asks before logging out and shows warnings other features register', async () => {
    await renderWithProviders(<ProfileScreen />);
    await act(async () => setLogoutWarning('sync', '2 entries are not synced yet.'));

    await fireEvent.press(screen.getByTestId('profile-logout'));
    const dialog = screen.getByTestId('logout-dialog');
    expect(within(dialog).getByText('2 entries are not synced yet.')).toBeTruthy();
    expect(mockSignOut).not.toHaveBeenCalled();

    await fireEvent.press(within(dialog).getByRole('button', { name: 'Log out' }));
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it('offers biometric sign-in only where the device supports it', async () => {
    await renderWithProviders(<ProfileScreen />);
    expect(screen.getByText('Sign in with fingerprint')).toBeTruthy();
    expect(screen.getByText('Off')).toBeTruthy();
  });
});

describe('initials', () => {
  it('uses the first and last name', () => {
    expect(initials('Arben Krasniqi')).toBe('AK');
    expect(initials('Lena Maria Schulz')).toBe('LS');
    expect(initials('Dardan')).toBe('D');
  });
});
