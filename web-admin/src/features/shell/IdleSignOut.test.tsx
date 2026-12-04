import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render } from '@testing-library/react';
import { IdleSignOut, LAST_INPUT_KEY } from './IdleSignOut';

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const MINUTE = 60_000;
const fetchMock = vi.fn<typeof fetch>();
let queryClient: QueryClient;

function renderIdle(minutes = 30) {
  queryClient = new QueryClient();
  queryClient.setQueryData(['settings', 'company'], { companyName: 'kept until sign-out' });
  return render(
    <QueryClientProvider client={queryClient}>
      <IdleSignOut minutes={minutes} />
    </QueryClientProvider>,
  );
}

function logoutCalls() {
  return fetchMock.mock.calls.filter(([url]) => url === '/api/auth/logout');
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
  router.replace.mockReset();
  router.refresh.mockReset();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/settings/security?tab=sessions');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('IdleSignOut', () => {
  it('signs out after the window without input and says why on the sign-in page', async () => {
    renderIdle(30);
    await act(() => vi.advanceTimersByTimeAsync(29 * MINUTE));
    expect(logoutCalls()).toHaveLength(0);

    await act(() => vi.advanceTimersByTimeAsync(MINUTE + 15_000));
    expect(logoutCalls()).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
    });
    expect(router.replace).toHaveBeenCalledWith(
      `/session-expired?idle=30&next=${encodeURIComponent('/settings/security?tab=sessions')}`,
    );
    expect(queryClient.getQueryData(['settings', 'company'])).toBeUndefined();
  });

  it('counts pointer, keyboard and focus as activity, and nothing the page does by itself', async () => {
    renderIdle(30);
    await act(() => vi.advanceTimersByTimeAsync(20 * MINUTE));
    fireEvent.pointerMove(window);
    await act(() => vi.advanceTimersByTimeAsync(20 * MINUTE));
    fireEvent.keyDown(window, { key: 'a' });
    await act(() => vi.advanceTimersByTimeAsync(20 * MINUTE));
    fireEvent.focus(window);
    // Background requests (polling, refetches) are not input.
    await act(() => fetch('/api/backend/api/v1/me/alerts/unread-count'));
    await act(() => vi.advanceTimersByTimeAsync(20 * MINUTE));
    expect(logoutCalls()).toHaveLength(0);

    await act(() => vi.advanceTimersByTimeAsync(10 * MINUTE + 15_000));
    expect(logoutCalls()).toHaveLength(1);
  });

  it('stays signed in while another tab of the dashboard is in use', async () => {
    renderIdle(30);
    await act(() => vi.advanceTimersByTimeAsync(25 * MINUTE));
    window.localStorage.setItem(LAST_INPUT_KEY, String(Date.now()));
    await act(() => vi.advanceTimersByTimeAsync(25 * MINUTE));
    expect(logoutCalls()).toHaveLength(0);
    await act(() => vi.advanceTimersByTimeAsync(5 * MINUTE + 15_000));
    expect(logoutCalls()).toHaveLength(1);
  });

  it('does not let input after the window bring the session back', async () => {
    renderIdle(15);
    // Timers stop while the computer sleeps; the clock does not.
    vi.setSystemTime(Date.now() + 2 * 60 * MINUTE);
    fireEvent.pointerDown(window);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(logoutCalls()).toHaveLength(1);
    expect(router.replace).toHaveBeenCalledWith(
      `/session-expired?idle=15&next=${encodeURIComponent('/settings/security?tab=sessions')}`,
    );
  });

  it('tries again when the dashboard server could not be reached', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderIdle(15);
    await act(() => vi.advanceTimersByTimeAsync(15 * MINUTE));
    expect(logoutCalls()).toHaveLength(1);
    expect(router.replace).not.toHaveBeenCalled();

    await act(() => vi.advanceTimersByTimeAsync(15_000));
    expect(logoutCalls()).toHaveLength(2);
    expect(router.replace).toHaveBeenCalledTimes(1);
  });

  it('stops watching when the dashboard is left', async () => {
    const { unmount } = renderIdle(15);
    unmount();
    await act(() => vi.advanceTimersByTimeAsync(60 * MINUTE));
    expect(logoutCalls()).toHaveLength(0);
  });
});
