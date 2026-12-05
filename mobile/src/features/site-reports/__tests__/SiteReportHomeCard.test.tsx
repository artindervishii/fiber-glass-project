import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { installFetch, jsonResponse } from '@/api/__tests__/testServer';
import { useToastStore } from '@/components';
import { useSessionStore } from '@/features/auth';
import { clearTestClients, freezeToday, renderScreen } from '@/features/hours/__tests__/renderScreen';
import { setDatabaseForTests } from '@/offline/db';
import { createMemoryDatabase } from '@/offline/__tests__/memoryDb';
import { setOnline } from '@/offline/store';

import { SiteReportHomeCard } from '../SiteReportHomeCard';
import type { SiteReportSummaryResponse } from '../types';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args) } }));
jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
}));
jest.mock('@/features/attendance/api', () => ({
  useMyJobSites: () => ({
    sites: [
      { id: 'site-other', name: 'Markkleeberg', assignedToday: false },
      { id: 'site-1', name: 'FTTH Leipzig-Gohlis · Lot 3', assignedToday: true },
    ],
  }),
}));

const LIST = 'GET /api/v1/me/site-reports';
const MARKUS = { id: 'emp-1', displayName: 'Markus Vogel', employeeNumber: 'FG-1001' };

const summary = (overrides: Partial<SiteReportSummaryResponse> = {}): SiteReportSummaryResponse => ({
  id: 'report-1',
  jobSite: { id: 'site-1', name: 'FTTH Leipzig-Gohlis · Lot 3' },
  date: '2026-12-05',
  status: 'DRAFT',
  author: MARKUS,
  crewCount: 3,
  crewWorkedMinutes: 540,
  photoCount: 0,
  hasObstructions: false,
  hasIncidents: false,
  ...overrides,
});

const page = (items: SiteReportSummaryResponse[]) => ({
  items,
  page: 0,
  size: 1,
  totalItems: items.length,
  totalPages: items.length > 0 ? 1 : 0,
});

const access = (permissions: string[]) => () =>
  jsonResponse(200, {
    userId: 'user-1',
    canUseDashboard: false,
    roles: ['SUPERVISOR'],
    permissions: permissions.map((code) => ({ code })),
  });

let db: ReturnType<typeof createMemoryDatabase>;

beforeEach(() => {
  freezeToday(new Date(2026, 11, 5, 9, 0));
  db = createMemoryDatabase();
  setDatabaseForTests(db);
  setOnline(true);
  mockPush.mockReset();
  useToastStore.setState({ current: null, queue: [] });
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

describe("Home: today's site report", () => {
  it('starts the draft for the site assigned today and opens it', async () => {
    const server = installFetch({
      'GET /api/v1/me/access': access(['sitereports.write']),
      [LIST]: () => jsonResponse(200, page([])),
      'POST /api/v1/me/site-reports': () => jsonResponse(201, { id: 'report-new' }),
    });
    await renderScreen(<SiteReportHomeCard timeZone="Europe/Berlin" />);
    expect(await screen.findByText('Not started')).toBeTruthy();
    expect(screen.getByText('FTTH Leipzig-Gohlis · Lot 3')).toBeTruthy();
    const list = new URL(
      server.calls.find((call) => call.method === 'GET' && call.url.includes('site-reports'))!.url,
    );
    expect(Object.fromEntries(list.searchParams)).toMatchObject({
      jobSiteId: 'site-1',
      from: '2026-12-05',
      to: '2026-12-05',
    });

    await fireEvent.press(screen.getByTestId('home-site-report'));
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith({ pathname: '/site-reports/[id]', params: { id: 'report-new' } }),
    );
    const create = server.calls.find((call) => call.method === 'POST');
    expect(await create!.json()).toEqual({ jobSiteId: 'site-1', date: '2026-12-05' });
  });

  it("uses the open session's job site and opens its existing report", async () => {
    const server = installFetch({
      'GET /api/v1/me/access': access(['sitereports.write']),
      [LIST]: () =>
        jsonResponse(
          200,
          page([summary({ id: 'report-9', jobSite: { id: 'site-other', name: 'Markkleeberg' } })]),
        ),
    });
    await renderScreen(
      <SiteReportHomeCard
        sessionJobSite={{ id: 'site-other', name: 'Markkleeberg' }}
        timeZone="Europe/Berlin"
      />,
    );
    expect(await screen.findByText('Draft')).toBeTruthy();
    expect(screen.getByText('Markkleeberg')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('home-site-report'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/site-reports/[id]', params: { id: 'report-9' } });
    expect(server.count('POST /api/v1/me/site-reports')).toBe(0);
  });

  it('says a report needs a connection to start when offline', async () => {
    const server = installFetch({
      'GET /api/v1/me/access': access(['sitereports.write']),
      [LIST]: () => jsonResponse(200, page([])),
    });
    await renderScreen(<SiteReportHomeCard timeZone="Europe/Berlin" />);
    await screen.findByText('Not started');
    await act(async () => setOnline(false));
    await fireEvent.press(screen.getByTestId('home-site-report'));
    expect(useToastStore.getState().current?.message).toBe(
      "You're offline. Connect to the internet to start a report.",
    );
    expect(server.count('POST /api/v1/me/site-reports')).toBe(0);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('is not shown without the permission to write site reports', async () => {
    const server = installFetch({ 'GET /api/v1/me/access': access(['attendance.self']) });
    await renderScreen(<SiteReportHomeCard timeZone="Europe/Berlin" />);
    await waitFor(() => expect(server.count('GET /api/v1/me/access')).toBe(1));
    expect(screen.queryByTestId('home-site-report')).toBeNull();
    expect(server.count(LIST)).toBe(0);
  });
});
