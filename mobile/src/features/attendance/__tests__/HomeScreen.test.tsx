import { act, fireEvent, screen, within } from '@testing-library/react-native';

import { queryClient } from '@/api';
import { renderWithProviders } from '@/components/__tests__/renderWithProviders';
import { setDatabaseForTests } from '@/offline/db';
import { appendEvent, listEvents, type OutboxEvent } from '@/offline/outbox';
import { saveSnapshot, type AttendanceStatus } from '@/offline/snapshot';
import { loadOfflineUser, setOnline, storeSnapshot, useOfflineStore } from '@/offline/store';
import { RULES, snapshotFixture, workingSnapshot } from '@/offline/__tests__/fixtures';
import { createMemoryDatabase } from '@/offline/__tests__/memoryDb';

import { HomeScreen } from '../HomeScreen';

const USER = 'user-arben';
const mockPush = jest.fn();
const mockCapture = jest.fn();
const mockStopCapture = jest.fn();
const mockPermission = jest.fn();
const mockServices = jest.fn(() => true);
/** The server status request; a test sets isPending/isFetching to stand for the first load. */
let mockStatusQuery = { isError: false, isPending: false, isFetching: false };

jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
  },
  useFocusEffect: jest.fn(),
}));
jest.mock('@/features/auth', () => {
  const actual = jest.requireActual('@/features/auth');
  return {
    ...actual,
    useCurrentUser: () => ({ id: 'user-arben', displayName: 'Arben Krasniqi', language: 'en' }),
  };
});
jest.mock('@/features/profile/api', () => ({
  useMyProfile: () => ({
    data: {
      firstName: 'Arben',
      timeZone: 'Europe/Berlin',
      supervisor: { id: 's', name: 'Markus Vogel', phone: '0341 555 0142' },
    },
  }),
}));
jest.mock('../api', () => ({
  useAttendanceStatusQuery: () => ({ ...mockStatusQuery, refetch: jest.fn() }),
  useMyJobSites: () => ({
    sites: [
      {
        id: 'site-3',
        name: 'FTTH Leipzig-Gohlis · Lot 3',
        address: 'Georg-Schumann-Straße 118',
        assignedToday: true,
        project: { id: 'p', name: 'FTTH' },
      },
    ],
    fromCache: false,
    isLoading: false,
    refetch: jest.fn(),
  }),
}));
jest.mock('@/features/notifications', () => ({
  notificationKeys: { unreadCount: ['notifications', 'unread-count'], urgent: ['notifications', 'urgent'] },
  UrgentAnnouncementBanner: () => null,
  useUnreadCount: () => ({ data: 3, refetch: jest.fn() }),
  requestPushPermission: jest.fn(async () => false),
}));
jest.mock('@/features/hours/api', () => ({ useTimesheetWeek: () => ({ data: undefined }) }));
// The phase-4 cards load their own data and have their own tests (features/briefings, features/site-reports).
jest.mock('@/features/briefings/BriefingHomeCard', () => ({ BriefingHomeCard: () => null }));
jest.mock('@/features/site-reports/SiteReportHomeCard', () => ({ SiteReportHomeCard: () => null }));
jest.mock('@/offline/sync', () => ({
  requestSync: jest.fn(async () => null),
  activeUserId: () => 'user-arben',
  ATTENDANCE_STATUS_KEY: ['attendance', 'status'],
  TIMESHEETS_KEY: ['timesheets'],
}));
jest.mock('../notifications', () => ({
  scheduleReminders: jest.fn(async () => undefined),
  showOngoing: jest.fn(async () => undefined),
  hideOngoing: jest.fn(async () => undefined),
  ongoingContent: jest.fn(() => null),
  shouldAskForNotifications: jest.fn(async () => false),
  markNotificationQuestionAnswered: jest.fn(),
}));
jest.mock('../location', () => {
  const actual = jest.requireActual('../location');
  return {
    ...actual,
    ensureLocationPermission: () => mockPermission(),
    locationServicesEnabled: async () => mockServices(),
    askToEnableLocation: async () => undefined,
    getLocationPermission: () => mockPermission(),
    captureFix: (ms: number) => mockCapture(ms),
    captureStopFix: (ms: number) => mockStopCapture(ms),
    reverseGeocode: async () => ({ street: 'Georg-Schumann-Straße 118', place: '04155 Leipzig' }),
  };
});

let db: ReturnType<typeof createMemoryDatabase>;

function at(iso: string) {
  jest.setSystemTime(new Date(iso));
}

function setup(status: AttendanceStatus | null, events: (() => OutboxEvent)[] = []) {
  if (status) saveSnapshot(USER, status, Date.parse(status.serverTime));
  for (const add of events) add();
  loadOfflineUser(USER);
}

async function renderHome() {
  await renderWithProviders(<HomeScreen />);
}

const add =
  (type: OutboxEvent['type'], iso: string, extra: Partial<Parameters<typeof appendEvent>[1]> = {}) =>
  () =>
    appendEvent(USER, { type, occurredAtMs: Date.parse(iso), timeZone: 'Europe/Berlin', ...extra });

beforeEach(() => {
  jest.useFakeTimers();
  mockStatusQuery = { isError: false, isPending: false, isFetching: false };
  db = createMemoryDatabase();
  setDatabaseForTests(db);
  setOnline(true);
  mockPermission.mockReset();
  mockCapture.mockReset();
  mockPermission.mockResolvedValue({ status: 'granted', canAskAgain: true });
  mockServices.mockReturnValue(true);
  mockStopCapture.mockReset();
  // Stops take the same fix as starts unless a test says otherwise (they may also use a recent one).
  mockStopCapture.mockImplementation((ms: number) => mockCapture(ms));
  mockCapture.mockResolvedValue({
    kind: 'captured',
    location: { status: 'CAPTURED', latitude: 51.36, longitude: 12.37, accuracyMeters: 8 },
    coords: { latitude: 51.36, longitude: 12.37, accuracyMeters: 8 },
  });
});

afterEach(() => {
  loadOfflineUser(null);
  setDatabaseForTests(null);
  db.close();
  jest.useRealTimers();
  mockPush.mockReset();
});

describe('Home refresh', () => {
  it('pull to refresh also reloads the urgent announcement banner (no push in between)', async () => {
    at('2026-11-27T06:10:00Z');
    setup(snapshotFixture());
    const refetch = jest.spyOn(queryClient, 'refetchQueries').mockResolvedValue(undefined);
    try {
      await renderHome();
      await act(async () => {
        // The scroll view holds Home's RefreshControl; pulling down calls its onRefresh.
        const [scroll] = screen.container.queryAll((node) => node.props.refreshControl != null);
        await scroll?.props.refreshControl.props.onRefresh();
      });
      expect(refetch).toHaveBeenCalledWith({ queryKey: ['notifications', 'urgent'], type: 'active' });
    } finally {
      refetch.mockRestore();
    }
  });
});

describe('Home loading', () => {
  it('first status on this phone: hero and week placeholders instead of a guessed Not working · 0:00', async () => {
    at('2026-11-27T06:10:00Z');
    mockStatusQuery = { isError: false, isPending: true, isFetching: true };
    setup(null);
    await renderHome();
    expect(screen.getByTestId('home-hero-loading')).toBeTruthy();
    expect(screen.getByTestId('home-week-loading')).toBeTruthy();
    expect(screen.queryByText('Not working')).toBeNull();
    expect(screen.queryByText('0:00')).toBeNull();
    // Starting does not wait for the server: the button stays.
    expect(screen.getByText('Start Work')).toBeTruthy();

    mockStatusQuery = { isError: false, isPending: false, isFetching: false };
    await act(async () => {
      storeSnapshot(USER, snapshotFixture(), Date.now());
    });
    expect(screen.queryByTestId('home-hero-loading')).toBeNull();
    expect(screen.queryByTestId('home-week-loading')).toBeNull();
    expect(screen.getByText('Not working')).toBeTruthy();
    expect(screen.getByText('25:19')).toBeTruthy();
  });

  it('shows what is saved on the phone at once, with no placeholder while the status refreshes', async () => {
    at('2026-11-27T06:10:00Z');
    mockStatusQuery = { isError: false, isPending: false, isFetching: true };
    setup(snapshotFixture());
    await renderHome();
    expect(screen.queryByTestId('home-hero-loading')).toBeNull();
    expect(screen.queryByTestId('home-week-loading')).toBeNull();
    expect(screen.getByText('Not working')).toBeTruthy();
    expect(screen.getByText('25:19')).toBeTruthy();
  });

  it('a saved status from an earlier day is no guess for today: placeholders while the first request runs', async () => {
    at('2026-11-28T06:10:00Z'); // the fixture's status is from 27 Nov
    mockStatusQuery = { isError: false, isPending: true, isFetching: true };
    setup(snapshotFixture());
    await renderHome();
    expect(screen.getByTestId('home-hero-loading')).toBeTruthy();
    expect(screen.queryByText('Not working')).toBeNull();
  });

  it('offline, a saved status from an earlier day shows at once', async () => {
    at('2026-11-28T06:10:00Z');
    mockStatusQuery = { isError: false, isPending: true, isFetching: false };
    setOnline(false);
    setup(snapshotFixture());
    await renderHome();
    expect(screen.queryByTestId('home-hero-loading')).toBeNull();
    expect(screen.getByText('Not working')).toBeTruthy();
  });

  it('offline with nothing saved: the offline banner and the real hero, not an endless placeholder', async () => {
    at('2026-11-27T06:10:00Z');
    // Offline, TanStack Query pauses the request: pending but not fetching.
    mockStatusQuery = { isError: false, isPending: true, isFetching: false };
    setOnline(false);
    setup(null);
    await renderHome();
    expect(screen.queryByTestId('home-hero-loading')).toBeNull();
    expect(screen.getByTestId('home-offline')).toBeTruthy();
    expect(screen.getByText('Start Work')).toBeTruthy();
  });
});

describe('Home states', () => {
  it('not working: start button, job site with Change, the week so far', async () => {
    at('2026-11-27T06:10:00Z');
    setup(snapshotFixture());
    await renderHome();
    expect(screen.getByText('Good morning, Arben')).toBeTruthy();
    expect(screen.getByText('Not working')).toBeTruthy();
    expect(screen.getByText('0:00')).toBeTruthy();
    expect(screen.getByText('Start Work')).toBeTruthy();
    expect(screen.getByText('FTTH Leipzig-Gohlis · Lot 3')).toBeTruthy();
    expect(screen.getByText('Your location is saved once when you start.')).toBeTruthy();
    expect(screen.getByText('25:19')).toBeTruthy();
    expect(screen.getByText('of 40:00 h')).toBeTruthy();
    expect(screen.getByText('Leave')).toBeTruthy();
    expect(screen.getByText('Open')).toBeTruthy();
    expect(screen.getByText('Today')).toBeTruthy();
  });

  it('working: live timer from the saved start, break so far, break and stop buttons', async () => {
    at('2026-11-27T10:44:18Z');
    setup(
      workingSnapshot('2026-11-27T10:44:18Z', {
        today: { date: '2026-11-27', workedMinutes: 242, breakMinutes: 30, targetMinutes: 480 },
      }),
    );
    await renderHome();
    expect(screen.getByText('Working')).toBeTruthy();
    expect(screen.getByText('04:02:18')).toBeTruthy();
    expect(screen.getByText('Started 07:12 · Break 0:30 h')).toBeTruthy();
    expect(screen.getByText('Location saved at start · 07:12')).toBeTruthy();
    expect(screen.getByText('Start Break')).toBeTruthy();
    expect(screen.getByText('Stop Work')).toBeTruthy();
    expect(screen.getByText('29:21')).toBeTruthy();

    // The timer is derived from timestamps: one second later it shows one second more.
    await act(async () => {
      jest.advanceTimersByTime(1010);
    });
    expect(screen.getByText('04:02:19')).toBeTruthy();
  });

  it('on break: orange hero with the break timer and Resume Work', async () => {
    at('2026-11-27T10:56:45Z');
    setup(
      workingSnapshot('2026-11-27T10:44:00Z', {
        today: { date: '2026-11-27', workedMinutes: 242, breakMinutes: 30, targetMinutes: 480 },
      }),
      [add('BREAK_START', '2026-11-27T10:44:00Z')],
    );
    await renderHome();
    expect(screen.getByText('Enjoy your break, Arben')).toBeTruthy();
    expect(screen.getByText('On break')).toBeTruthy();
    expect(screen.getByText('00:12:45')).toBeTruthy();
    expect(screen.getByText('Break started 11:44 · Worked today 4:02 h')).toBeTruthy();
    expect(screen.getByText('Breaks under 1 minute are not recorded.')).toBeTruthy();
    expect(screen.getByText('Resume Work')).toBeTruthy();
  });

  it('offline with an unsent start: On device chip and saved on your device, no extra banner (as drawn)', async () => {
    at('2026-11-27T06:12:42Z');
    setup(snapshotFixture(), [
      add('WORK_START', '2026-11-27T06:12:00Z', {
        location: { status: 'CAPTURED' },
        jobSiteId: 'site-3',
        jobSiteName: 'FTTH Leipzig-Gohlis · Lot 3',
      }),
    ]);
    setOnline(false);
    useOfflineStore.setState({ lastOutcome: { kind: 'offline', pending: 1 } });
    await renderHome();
    expect(screen.queryByText('You’re offline')).toBeNull();
    expect(screen.getByText('On device')).toBeTruthy();
    expect(screen.getByText('00:00:42')).toBeTruthy();
    expect(screen.getByText('Started 07:12 · GPS position saved')).toBeTruthy();
    expect(screen.getByText('Saved on your device')).toBeTruthy();
  });

  it('offline on break: keeps the offline banner (the break hero has no saved-on-device line)', async () => {
    at('2026-11-27T10:56:45Z');
    setup(
      workingSnapshot('2026-11-27T10:44:00Z', {
        today: { date: '2026-11-27', workedMinutes: 242, breakMinutes: 30, targetMinutes: 480 },
      }),
      [add('BREAK_START', '2026-11-27T10:44:00Z')],
    );
    setOnline(false);
    useOfflineStore.setState({ lastOutcome: { kind: 'offline', pending: 1 } });
    await renderHome();
    expect(screen.getByText('On break')).toBeTruthy();
    expect(screen.getByText('You’re offline')).toBeTruthy();
  });

  it('offline and not working: the offline banner (offline-sync/no-internet)', async () => {
    at('2026-11-27T06:10:00Z');
    setup(snapshotFixture());
    setOnline(false);
    useOfflineStore.setState({ lastOutcome: { kind: 'offline', pending: 0 } });
    await renderHome();
    expect(screen.getByText('You’re offline')).toBeTruthy();
    expect(screen.getByText('Start Work')).toBeTruthy();
  });

  it('second session of the day: the day total next to the day’s first start and its breaks', async () => {
    // 07:00–11:00 Berlin worked, stopped, started again at 11:30: 4:30 h today at 12:00.
    at('2026-11-27T11:00:00Z');
    setup(
      workingSnapshot('2026-11-27T11:00:00Z', {
        session: {
          id: 'session-2',
          startedAt: '2026-11-27T10:30:00Z',
          startLocationStatus: 'CAPTURED',
          breaks: [],
        },
        today: {
          date: '2026-11-27',
          workedMinutes: 270,
          breakMinutes: 0,
          targetMinutes: 480,
          firstStartAt: '2026-11-27T06:00:00Z',
        },
      }),
    );
    await renderHome();
    const hero = within(screen.getByTestId('home-hero'));
    expect(hero.getByText('04:30:00')).toBeTruthy();
    // Started at the day's first start; the half hour between the sessions is the break.
    expect(hero.getByText('Started 07:00 · Break 0:30 h')).toBeTruthy();
    expect(hero.getByText('Location saved at start · 11:30')).toBeTruthy();
  });

  it('day completed after two sessions: first start to last end, gaps counted as break', async () => {
    at('2026-11-27T15:25:00Z');
    setup(
      snapshotFixture({
        serverTime: '2026-11-27T15:24:30Z',
        today: {
          date: '2026-11-27',
          workedMinutes: 450,
          breakMinutes: 15,
          targetMinutes: 480,
          firstStartAt: '2026-11-27T06:00:00Z',
        },
        lastCompletedSession: {
          id: 's2',
          startedAt: '2026-11-27T10:30:00Z',
          endedAt: '2026-11-27T15:24:00Z',
          workedMinutes: 279,
          breakMinutes: 15,
          stopLocationStatus: 'CAPTURED',
        },
      }),
    );
    await renderHome();
    const hero = within(screen.getByTestId('home-hero'));
    expect(hero.getByText('7:30')).toBeTruthy();
    // 07:00 to 16:24 is 9:24 h; 7:30 h of it worked leaves 1:54 h of breaks and gaps.
    expect(hero.getByText('07:00 – 16:24 · Break 1:54 h')).toBeTruthy();
  });

  it('day completed: total, Saved and synced, Start another session', async () => {
    at('2026-11-27T15:25:00Z');
    setup(
      snapshotFixture({
        serverTime: '2026-11-27T15:24:30Z',
        today: { date: '2026-11-27', workedMinutes: 507, breakMinutes: 45, targetMinutes: 480 },
        lastCompletedSession: {
          id: 's1',
          startedAt: '2026-11-27T06:12:00Z',
          endedAt: '2026-11-27T15:24:00Z',
          workedMinutes: 507,
          breakMinutes: 45,
          jobSite: { id: 'site-3', name: 'FTTH Leipzig-Gohlis · Lot 3' },
          stopLocationStatus: 'CAPTURED',
        },
      }),
    );
    await renderHome();
    expect(screen.getByText('Completed')).toBeTruthy();
    expect(within(screen.getByTestId('home-hero')).getByText('8:27')).toBeTruthy();
    expect(screen.getByText('07:12 – 16:24 · Break 0:45 h')).toBeTruthy();
    expect(screen.getByText('Saved and synced')).toBeTruthy();
    expect(screen.getByText('Start another session')).toBeTruthy();
  });

  it('asks for the break after the break threshold', async () => {
    at('2026-11-27T12:12:12Z');
    setup(
      workingSnapshot('2026-11-27T12:12:12Z', {
        session: { id: 's', startedAt: '2026-11-27T06:12:00Z', breaks: [] },
        today: { date: '2026-11-27', workedMinutes: 360, breakMinutes: 0, targetMinutes: 480 },
      }),
    );
    await renderHome();
    expect(screen.getByText('6 hours without a break')).toBeTruthy();
    expect(screen.getByText('A 30-minute break is required now. One tap starts it.')).toBeTruthy();
  });

  it('shows overtime and the near-limit warning from the rules', async () => {
    at('2026-11-26T16:22:41Z');
    const status = workingSnapshot('2026-11-26T16:22:41Z', {
      session: {
        id: 's',
        startedAt: '2026-11-26T06:05:00Z',
        breaks: [{ startedAt: '2026-11-26T10:00:00Z', endedAt: '2026-11-26T10:45:00Z' }],
      },
      today: { date: '2026-11-26', workedMinutes: 572, breakMinutes: 45, targetMinutes: 480 },
      flags: ['OVERTIME', 'NEAR_LIMIT'],
    });
    setup(status);
    await renderHome();
    expect(screen.getByText('Overtime + 1:32 h')).toBeTruthy();
    expect(screen.getByText('28 minutes to the daily limit')).toBeTruthy();
    expect(screen.getByText('The legal maximum is 10 hours a day. Finish up and stop work.')).toBeTruthy();
    expect(screen.queryByText(/approval/)).toBeNull();
  });

  it('opens Still working? at the limit and records I’m still working', async () => {
    at('2026-11-26T16:50:03Z');
    setup(
      workingSnapshot('2026-11-26T16:50:03Z', {
        session: {
          id: 's',
          startedAt: '2026-11-26T06:05:00Z',
          breaks: [{ startedAt: '2026-11-26T10:00:00Z', endedAt: '2026-11-26T10:45:00Z' }],
        },
        today: { date: '2026-11-26', workedMinutes: 600, breakMinutes: 45, targetMinutes: 480 },
        flags: ['OVERTIME', 'LIMIT_CHECK'],
      }),
    );
    await renderHome();
    expect(screen.getByText('Still working?')).toBeTruthy();
    expect(
      screen.getByText(
        'Your timer has been running for 10 hours, since 07:05. That is the legal daily limit.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText('No answer? The timer stops at midnight and the day is marked incomplete.'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('limit-confirm'));
    expect(listEvents(USER).map((e) => e.type)).toEqual(['LIMIT_CONFIRMED']);
  });

  it('I stopped earlier saves the stop with its position and opens the correction form', async () => {
    at('2026-11-26T16:50:03Z');
    setup(
      workingSnapshot('2026-11-26T16:50:03Z', {
        session: { id: 'long', startedAt: '2026-11-26T06:05:00Z', breaks: [] },
        today: { date: '2026-11-26', workedMinutes: 645, breakMinutes: 0, targetMinutes: 480 },
        flags: ['OVERTIME', 'LIMIT_CHECK'],
      }),
    );
    // No fresh fix in time, but a position from a minute ago with its accuracy (the stop fallback).
    mockStopCapture.mockResolvedValue({
      kind: 'captured',
      location: { status: 'CAPTURED', latitude: 51.36, longitude: 12.37, accuracyMeters: 18 },
      coords: { latitude: 51.36, longitude: 12.37, accuracyMeters: 18 },
    });
    await renderHome();
    await fireEvent.press(screen.getByTestId('limit-earlier'));

    expect(mockStopCapture).toHaveBeenCalledWith(3000);
    expect(mockCapture).not.toHaveBeenCalled();
    expect(listEvents(USER)[0]).toMatchObject({
      type: 'WORK_STOP',
      location: { status: 'CAPTURED', accuracyMeters: 18 },
    });
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/hours/correction',
      params: { date: '2026-11-26', reason: 'FORGOT_TO_STOP', sessionId: 'long' },
    });
  });

  it('shows yesterday’s missed clock-out without blocking the start', async () => {
    at('2026-11-27T06:04:00Z');
    setup(
      snapshotFixture({
        serverTime: '2026-11-27T06:04:00Z',
        openIssues: [
          {
            type: 'MISSING_CLOCK_OUT',
            date: '2026-11-26',
            sessionId: 'old',
            startedAt: '2026-11-26T06:05:00Z',
          },
        ],
      }),
    );
    await renderHome();
    expect(screen.getByText('You forgot to stop work')).toBeTruthy();
    expect(screen.getByText('You can start today before fixing yesterday.')).toBeTruthy();
    expect(screen.getByText('Start Work')).toBeTruthy();
    await fireEvent.press(screen.getByText('Request Correction'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/hours/correction',
      params: { date: '2026-11-26', reason: 'FORGOT_TO_STOP', sessionId: 'old' },
    });
    await fireEvent.press(screen.getByText('Later'));
    expect(screen.queryByText('You forgot to stop work')).toBeNull();
  });
});

describe('Home week after midnight', () => {
  /** Week of Monday 7 December as the server reports it while a session from Monday evening is still open. */
  function overnightWeek(mondayMinutes: number): AttendanceStatus['week'] {
    return {
      isoWeek: 50,
      isoYear: 2026,
      targetMinutes: 2400,
      workedMinutes: mondayMinutes,
      creditedMinutes: 0,
      days: [
        { date: '2026-12-07', kind: 'RECORDED', workedMinutes: mondayMinutes, creditedMinutes: 0 },
        { date: '2026-12-08', kind: 'TODAY', workedMinutes: 0, creditedMinutes: 0 },
        { date: '2026-12-09', kind: 'FUTURE', workedMinutes: 0, creditedMinutes: 0 },
        { date: '2026-12-10', kind: 'FUTURE', workedMinutes: 0, creditedMinutes: 0 },
        { date: '2026-12-11', kind: 'FUTURE', workedMinutes: 0, creditedMinutes: 0 },
        { date: '2026-12-12', kind: 'OFF', workedMinutes: 0, creditedMinutes: 0 },
        { date: '2026-12-13', kind: 'OFF', workedMinutes: 0, creditedMinutes: 0 },
      ],
    };
  }

  /** Started Monday 20:33 Berlin with a break from 21:00 to 23:00 (the case seen on the emulator). */
  const NIGHT_SESSION: AttendanceStatus['session'] = {
    id: 'night',
    startedAt: '2026-12-07T19:33:00Z',
    breaks: [{ startedAt: '2026-12-07T20:00:00Z', endedAt: '2026-12-07T22:00:00Z' }],
  };

  it('an open session from Monday evening counts on Monday only, not again on Tuesday', async () => {
    // Now Tuesday 00:51 Berlin: 2:18 worked, all of it Monday's.
    at('2026-12-07T23:51:00Z');
    setup(
      workingSnapshot('2026-12-07T23:51:00Z', {
        session: NIGHT_SESSION,
        today: { date: '2026-12-07', workedMinutes: 138, breakMinutes: 120, targetMinutes: 480 },
        week: overnightWeek(138),
      }),
    );
    await renderHome();
    const week = within(screen.getByTestId('home-week'));
    expect(week.getByLabelText('Mo, 2:18 hours')).toBeTruthy();
    expect(week.getByLabelText('Tu, Today')).toBeTruthy();
    expect(week.getAllByText('2:18')).toHaveLength(2); // Monday and the week total, not 4:36

    // The live minutes keep going to Monday.
    await act(async () => {
      jest.advanceTimersByTime(60_010);
    });
    expect(week.getByLabelText('Mo, 2:19 hours')).toBeTruthy();
    expect(week.getByLabelText('Tu, Today')).toBeTruthy();
  });

  it('a session stopped after midnight on this phone (not sent yet) stays on Monday', async () => {
    at('2026-12-08T00:10:00Z');
    setOnline(false);
    setup(
      workingSnapshot('2026-12-07T23:51:00Z', {
        session: NIGHT_SESSION,
        today: { date: '2026-12-07', workedMinutes: 138, breakMinutes: 120, targetMinutes: 480 },
        week: overnightWeek(138),
      }),
      [add('WORK_STOP', '2026-12-08T00:00:00Z')], // 01:00 Berlin
    );
    await renderHome();
    const week = within(screen.getByTestId('home-week'));
    expect(week.getByLabelText('Mo, 2:27 hours')).toBeTruthy();
    expect(week.getByLabelText('Tu, Today')).toBeTruthy();
  });

  it('once the server has the stop, Monday keeps the whole session and Tuesday starts empty', async () => {
    at('2026-12-08T06:10:00Z');
    setup(
      snapshotFixture({
        serverTime: '2026-12-08T06:10:00Z',
        today: { date: '2026-12-08', workedMinutes: 0, breakMinutes: 0, targetMinutes: 480 },
        week: overnightWeek(147),
      }),
    );
    await renderHome();
    const week = within(screen.getByTestId('home-week'));
    expect(week.getByLabelText('Mo, 2:27 hours')).toBeTruthy();
    expect(week.getByLabelText('Tu, Today')).toBeTruthy();
    expect(week.getAllByText('2:27')).toHaveLength(2);
  });
});

describe('Home buttons on short screens', () => {
  async function layout(testID: string, height: number) {
    await fireEvent(screen.getByTestId(testID), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 360, height } },
    });
  }
  /** Inline buttons scroll with the content; pinned ones sit outside the scroll view. */
  function scrollsWithContent(testID: string): boolean {
    for (let node = screen.getByTestId(testID).parent; node; node = node.parent) {
      if (node.type.includes('ScrollView')) return true;
    }
    return false;
  }

  async function working() {
    at('2026-11-27T10:44:18Z');
    setup(
      workingSnapshot('2026-11-27T10:44:18Z', {
        today: { date: '2026-11-27', workedMinutes: 242, breakMinutes: 30, targetMinutes: 480 },
      }),
    );
    await renderHome();
  }

  it('pins Start Break and Stop Work when content and buttons do not fit (360×640 while working)', async () => {
    await working();
    // 640 high, 72 of it header: 568 for the scroll view; inline would need 4+470+16+16+136+16 = 658.
    await layout('home-root', 640);
    await layout('home-header', 72);
    await layout('home-content', 470);
    await layout('home-footer', 136);
    expect(scrollsWithContent('home-stop')).toBe(false);

    // Pinned, the buttons sit 12 apart (132 high); converted back to the drawn spacing it still
    // does not fit, so the footer stays pinned instead of flipping back and forth.
    await layout('home-footer', 132);
    expect(scrollsWithContent('home-stop')).toBe(false);
  });

  it('keeps the drawn inline buttons when everything fits', async () => {
    await working();
    await layout('home-root', 844);
    await layout('home-header', 72);
    await layout('home-content', 470);
    await layout('home-footer', 136);
    expect(scrollsWithContent('home-stop')).toBe(true);
  });

  it('stays inline until it has measured (first frame as drawn)', async () => {
    await working();
    expect(scrollsWithContent('home-stop')).toBe(true);
  });
});

describe('Home actions', () => {
  it('Start Work saves the start with the GPS fix and job site, and Undo voids it', async () => {
    at('2026-11-27T06:12:00Z');
    setup(snapshotFixture());
    await renderHome();
    await fireEvent.press(screen.getByTestId('home-start'));
    await act(async () => {
      await Promise.resolve();
    });
    const [start] = listEvents(USER);
    expect(start).toMatchObject({
      type: 'WORK_START',
      status: 'SAVED',
      jobSiteId: 'site-3',
      location: { status: 'CAPTURED', accuracyMeters: 8 },
      occurredAt: '2026-11-27T06:12:00.000Z',
    });
    expect(screen.getByText('Work started')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('work-started-undo'));
    expect(listEvents(USER).map((e) => e.type)).toEqual(['WORK_START', 'VOID']);
    expect(listEvents(USER)[1]?.voidsClientEventId).toBe(start?.clientEventId);
    expect(screen.getByText('Start Work')).toBeTruthy();
  });

  it('without location permission shows the permission sheet and does not start', async () => {
    at('2026-11-27T06:10:00Z');
    mockPermission.mockResolvedValue({ status: 'denied', canAskAgain: false });
    setup(snapshotFixture());
    await renderHome();
    await fireEvent.press(screen.getByTestId('home-start'));
    expect(screen.getByText('Location access is off')).toBeTruthy();
    expect(
      screen.getByText(
        'Can’t change it? Call your supervisor Markus Vogel on 0341 555 0142 to record your start.',
      ),
    ).toBeTruthy();
    expect(listEvents(USER)).toEqual([]);
  });

  it('starts without location when the company does not require it', async () => {
    at('2026-11-27T06:10:00Z');
    mockPermission.mockResolvedValue({ status: 'denied', canAskAgain: false });
    setup(snapshotFixture({ policy: { ...RULES, locationRequiredToStart: false } }));
    await renderHome();
    await fireEvent.press(screen.getByTestId('home-start'));
    expect(listEvents(USER)[0]?.location).toEqual({ status: 'PERMISSION_DENIED' });
  });

  it('when location is optional, a missing fix or switched-off location starts without a sheet', async () => {
    at('2026-11-27T06:10:00Z');
    mockCapture.mockResolvedValue({ kind: 'unavailable', reason: 'timeout' });
    setup(snapshotFixture({ policy: { ...RULES, locationRequiredToStart: false } }));
    await renderHome();
    await fireEvent.press(screen.getByTestId('home-start'));
    expect(screen.queryByText('We can’t find your location')).toBeNull();
    expect(listEvents(USER)[0]?.location).toEqual({ status: 'UNAVAILABLE' });
    expect(screen.getByText('The time is recorded.')).toBeTruthy();
  });

  it('no GPS fix: Try again or start flagged for review', async () => {
    at('2026-11-27T06:10:00Z');
    mockCapture.mockResolvedValue({ kind: 'unavailable', reason: 'timeout' });
    setup(snapshotFixture());
    await renderHome();
    await fireEvent.press(screen.getByTestId('home-start'));
    expect(screen.getByText('We can’t find your location')).toBeTruthy();
    expect(
      screen.getByText('Flagged starts record the time. Markus Vogel confirms the job site.'),
    ).toBeTruthy();
    expect(listEvents(USER)).toEqual([]);
    await fireEvent.press(screen.getByTestId('gps-flag'));
    expect(listEvents(USER)[0]).toMatchObject({ type: 'WORK_START', location: { status: 'UNAVAILABLE' } });
  });

  it('with location switched off, offers Try again or a flagged start without asking for permission', async () => {
    at('2026-11-27T06:10:00Z');
    mockServices.mockReturnValue(false);
    setup(snapshotFixture());
    await renderHome();
    await fireEvent.press(screen.getByTestId('home-start'));
    expect(screen.getByText('Location is turned off on this phone. Turn it on and try again.')).toBeTruthy();
    expect(mockPermission).not.toHaveBeenCalled();
    expect(listEvents(USER)).toEqual([]);
  });

  it('Break and Resume write to the outbox in one tap each', async () => {
    at('2026-11-27T10:44:00Z');
    setup(
      workingSnapshot('2026-11-27T10:44:00Z', {
        today: { date: '2026-11-27', workedMinutes: 242, breakMinutes: 30, targetMinutes: 480 },
      }),
    );
    await renderHome();
    await fireEvent.press(screen.getByTestId('home-start-break'));
    expect(screen.getByText('Resume Work')).toBeTruthy();
    at('2026-11-27T11:00:00Z');
    await fireEvent.press(screen.getByTestId('home-resume'));
    expect(listEvents(USER).map((e) => e.type)).toEqual(['BREAK_START', 'BREAK_END']);
    expect(screen.getByText('Start Break')).toBeTruthy();
  });

  it('Stop Work asks first, then saves the stop (without GPS too) and opens the result', async () => {
    at('2026-11-27T15:24:06Z');
    mockCapture.mockResolvedValue({ kind: 'unavailable', reason: 'timeout' });
    setup(
      workingSnapshot('2026-11-27T15:24:06Z', {
        today: { date: '2026-11-27', workedMinutes: 507, breakMinutes: 30, targetMinutes: 480 },
      }),
    );
    await renderHome();
    await fireEvent.press(screen.getByTestId('home-stop'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText('Stop work for today?')).toBeTruthy();
    expect(screen.getByText('07:12 – 16:24')).toBeTruthy();
    expect(screen.getByText('No GPS signal right now')).toBeTruthy();
    expect(listEvents(USER)).toEqual([]);
    await fireEvent.press(screen.getByTestId('stop-confirm'));
    expect(listEvents(USER)[0]).toMatchObject({ type: 'WORK_STOP', location: { status: 'UNAVAILABLE' } });
    expect(mockPush).toHaveBeenCalledWith('/attendance/completed');
  });
});
