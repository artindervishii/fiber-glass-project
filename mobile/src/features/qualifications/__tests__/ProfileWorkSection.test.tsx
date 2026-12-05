import { fireEvent, screen } from '@testing-library/react-native';

import { installFetch, jsonResponse } from '@/api/__tests__/testServer';
import { useSessionStore } from '@/features/auth';
import type { MyBriefingResponse } from '@/features/briefings/types';
import { clearTestClients, freezeToday, renderScreen } from '@/features/hours/__tests__/renderScreen';
import { setDatabaseForTests } from '@/offline/db';
import { createMemoryDatabase } from '@/offline/__tests__/memoryDb';

import { ProfileWorkSection } from '../ProfileWorkSection';
import type { QualificationResponse } from '../types';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));
jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
}));

const qualification = (id: string, status: QualificationResponse['status']): QualificationResponse => ({
  id,
  employee: { id: 'emp-1', displayName: 'Markus Vogel', employeeNumber: 'FG-1001' },
  type: { id: `type-${id}`, name: `Type ${id}` },
  issuedOn: '2024-03-01',
  status,
  createdAt: '2024-03-01T08:00:00Z',
  updatedAt: '2024-03-01T08:00:00Z',
  version: 0,
});

const briefing = (id: string, status: MyBriefingResponse['status']): MyBriefingResponse => ({
  id,
  title: `Briefing ${id}`,
  dueOn: '2026-12-12',
  status,
  overdue: false,
  publishedAt: '2026-12-01T08:00:00Z',
  hasQuestions: false,
  hasAttachment: false,
});

function serve(permissions: string[]) {
  return installFetch({
    'GET /api/v1/me/qualifications': () =>
      jsonResponse(200, {
        items: [
          qualification('a', 'EXPIRED'),
          qualification('b', 'EXPIRING_SOON'),
          qualification('c', 'VALID'),
        ],
      }),
    'GET /api/v1/me/briefings': () =>
      jsonResponse(200, {
        items: [briefing('1', 'PENDING'), briefing('2', 'PENDING'), briefing('3', 'CONFIRMED')],
      }),
    'GET /api/v1/me/access': () =>
      jsonResponse(200, {
        userId: 'user-1',
        canUseDashboard: false,
        roles: ['SUPERVISOR'],
        permissions: permissions.map((code) => ({ code })),
      }),
  });
}

let db: ReturnType<typeof createMemoryDatabase>;

beforeEach(() => {
  freezeToday(new Date(2026, 11, 5, 9, 0));
  db = createMemoryDatabase();
  setDatabaseForTests(db);
  mockPush.mockReset();
  useSessionStore.setState({
    status: 'signedIn',
    user: { id: 'user-1', displayName: 'Markus Vogel', language: 'en' },
  });
});
afterEach(() => {
  clearTestClients();
  setDatabaseForTests(null);
  db.close();
  jest.useRealTimers();
});

describe('Profile › Work and safety', () => {
  it('shows what needs attention and, for supervisors, the site reports', async () => {
    serve(['attendance.self', 'sitereports.write']);
    await renderScreen(<ProfileWorkSection />);
    expect(await screen.findByText('1 expired · 1 expires soon')).toBeTruthy();
    expect(await screen.findByText('2 to confirm')).toBeTruthy();
    expect(await screen.findByTestId('profile-site-reports')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('profile-qualifications'));
    await fireEvent.press(screen.getByTestId('profile-briefings'));
    await fireEvent.press(screen.getByTestId('profile-site-reports'));
    expect(mockPush.mock.calls.map(([path]) => path)).toEqual([
      '/profile/qualifications',
      '/briefings',
      '/site-reports',
    ]);
  });

  it('leaves out site reports without the permission', async () => {
    const server = serve(['attendance.self']);
    await renderScreen(<ProfileWorkSection />);
    expect(await screen.findByText('2 to confirm')).toBeTruthy();
    expect(server.count('GET /api/v1/me/access')).toBe(1);
    expect(screen.queryByTestId('profile-site-reports')).toBeNull();
  });
});
