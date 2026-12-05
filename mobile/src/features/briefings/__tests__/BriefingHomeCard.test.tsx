import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { installFetch, jsonResponse } from '@/api/__tests__/testServer';
import { useSessionStore } from '@/features/auth';
import { clearTestClients, freezeToday, renderScreen } from '@/features/hours/__tests__/renderScreen';

import { BriefingHomeCard } from '../BriefingHomeCard';
import type { MyBriefingResponse } from '../types';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args) } }));
jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
}));

const briefing = (overrides: Partial<MyBriefingResponse>): MyBriefingResponse => ({
  id: 'b-1',
  title: 'Yearly safety instruction 2026',
  dueOn: '2026-12-12',
  status: 'PENDING',
  overdue: false,
  publishedAt: '2026-12-01T08:00:00Z',
  hasQuestions: true,
  hasAttachment: false,
  ...overrides,
});

beforeEach(() => {
  freezeToday(new Date(2026, 11, 5, 9, 0));
  mockPush.mockReset();
  useSessionStore.setState({
    status: 'signedIn',
    user: { id: 'user-1', displayName: 'Arben', language: 'en' },
  });
});
afterEach(() => {
  clearTestClients();
  jest.useRealTimers();
});

describe('Home briefing card', () => {
  it('shows the most urgent briefing to confirm and opens it', async () => {
    installFetch({
      'GET /api/v1/me/briefings': () =>
        jsonResponse(200, {
          items: [
            briefing({ id: 'b-1' }),
            briefing({ id: 'b-2', title: 'Working at height', dueOn: '2026-12-01', overdue: true }),
            briefing({ id: 'b-3', status: 'CONFIRMED', confirmedAt: '2026-12-02T08:00:00Z' }),
          ],
        }),
    });
    await renderScreen(<BriefingHomeCard />);
    expect(await screen.findByText('Safety briefing to confirm')).toBeTruthy();
    expect(screen.getByText('Working at height · Overdue · +1 more')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('home-briefing'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/briefings/[id]', params: { id: 'b-2' } });
  });

  it('stays away when every briefing is confirmed', async () => {
    const server = installFetch({
      'GET /api/v1/me/briefings': () =>
        jsonResponse(200, {
          items: [briefing({ status: 'CONFIRMED', confirmedAt: '2026-12-02T08:00:00Z' })],
        }),
    });
    await renderScreen(<BriefingHomeCard />);
    await waitFor(() => expect(server.count('GET /api/v1/me/briefings')).toBe(1));
    expect(screen.queryByTestId('home-briefing')).toBeNull();
  });
});
