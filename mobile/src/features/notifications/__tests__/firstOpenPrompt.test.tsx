import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/components/__tests__/renderWithProviders';
import type { SessionStatus } from '@/features/auth';

import { markNotificationQuestionAnswered, shouldAskForNotifications } from '../askOnce';
import { FIRST_OPEN_DELAY_MS, NotificationFirstOpenPrompt } from '../FirstOpenPrompt';
import { requestPushPermission } from '../push';

let mockStatus: SessionStatus = 'signedIn';

jest.mock('@/features/auth', () => ({
  useCurrentUser: () => ({ id: 'user-dardan' }),
  useSessionStore: (select: (state: { status: string }) => unknown) => select({ status: mockStatus }),
}));
jest.mock('../askOnce', () => ({
  shouldAskForNotifications: jest.fn(),
  markNotificationQuestionAnswered: jest.fn(),
}));
jest.mock('../push', () => ({ requestPushPermission: jest.fn(async () => true) }));

const shouldAsk = jest.mocked(shouldAskForNotifications);
const markAnswered = jest.mocked(markNotificationQuestionAnswered);
const request = jest.mocked(requestPushPermission);

const TITLE = 'Turn on notifications?';

/** Renders the prompt and lets the permission check and the settle delay run. */
async function open() {
  await renderWithProviders(<NotificationFirstOpenPrompt />);
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    jest.advanceTimersByTime(FIRST_OPEN_DELAY_MS);
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  mockStatus = 'signedIn';
  shouldAsk.mockReset();
  markAnswered.mockReset();
  request.mockClear();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('NotificationFirstOpenPrompt', () => {
  it('explains first, after the screen settled, and opens the system dialog on Turn on', async () => {
    shouldAsk.mockResolvedValue(true);
    await renderWithProviders(<NotificationFirstOpenPrompt />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByText(TITLE)).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(FIRST_OPEN_DELAY_MS);
    });
    expect(screen.getByText(TITLE)).toBeTruthy();
    expect(shouldAsk).toHaveBeenCalledWith('user-dardan');

    await fireEvent.press(screen.getByTestId('notification-first-open-confirm'));
    expect(markAnswered).toHaveBeenCalledWith('user-dardan');
    expect(request).toHaveBeenCalledWith('user-dardan');
  });

  it('remembers Not now without opening the system dialog', async () => {
    shouldAsk.mockResolvedValue(true);
    await open();
    await fireEvent.press(screen.getByTestId('notification-first-open-cancel'));
    expect(markAnswered).toHaveBeenCalledWith('user-dardan');
    expect(request).not.toHaveBeenCalled();
  });

  it('stays away when there is nothing to ask', async () => {
    shouldAsk.mockResolvedValue(false);
    await open();
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it('does not ask over the lock screen or a due password change', async () => {
    shouldAsk.mockResolvedValue(true);
    mockStatus = 'locked';
    await open();
    mockStatus = 'mustChangePassword';
    await open();
    expect(shouldAsk).not.toHaveBeenCalled();
    expect(screen.queryByText(TITLE)).toBeNull();
  });
});
