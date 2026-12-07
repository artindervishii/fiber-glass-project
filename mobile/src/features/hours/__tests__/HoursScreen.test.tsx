import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { installFetch, jsonResponse } from '@/api/__tests__/testServer';

import { HoursScreen } from '../HoursScreen';
import { summary, week48 } from './fixtures';
import { clearTestClients, freezeToday, renderScreen } from './renderScreen';

const mockPush = jest.fn();
const mockNavigate = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: mockNavigate, back: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
}));
jest.mock('@/features/profile/api', () => ({
  useMyProfile: () => ({ data: { timeZone: 'Europe/Berlin' } }),
}));

function emptyWeek(start: string) {
  const base = new Date(`${start}T00:00:00`);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(base);
    date.setDate(base.getDate() + i);
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return summary({ date: iso, kind: i < 5 ? 'RECORDED' : 'OFF', dayType: i < 5 ? 'WORKDAY' : 'WEEKEND' });
  });
  const endDate = days[6]?.date ?? start;
  return {
    ...week48(),
    startDate: start,
    endDate,
    days,
    workedMinutes: 0,
    creditedMinutes: 0,
    remainingMinutes: 2400,
  };
}

function serve() {
  return installFetch({
    'GET /api/v1/me/timesheets/week': (request) => {
      const date = new URL(request.url).searchParams.get('date');
      return jsonResponse(200, date === '2026-11-23' ? week48() : emptyWeek(date ?? ''));
    },
    'GET /api/v1/me/timesheets/month': () => jsonResponse(200, monthOfNovember()),
  });
}

function monthOfNovember() {
  return {
    employeeId: 'emp-1',
    month: '2026-11',
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    days: [
      ...week48().days,
      summary({ date: '2026-11-18', kind: 'OFF', dayType: 'HOLIDAY', holidayName: 'Buß- und Bettag' }),
    ],
    weeks: [],
    targetMinutes: 9600,
    workedMinutes: 8350,
    creditedMinutes: 0,
    breakMinutes: 810,
    overtimeMinutes: 195,
    remainingMinutes: 1250,
    workingDays: 20,
    workedDays: 17,
  };
}

beforeEach(() => {
  freezeToday(new Date(2026, 10, 27, 11, 44)); // Friday of week 48, as on hours/week
  mockPush.mockReset();
});
afterEach(() => {
  clearTestClients();
  jest.useRealTimers();
});

describe('HoursScreen', () => {
  it('shows the current week with server totals and stops at it', async () => {
    serve();
    await renderScreen(<HoursScreen />);
    expect(await screen.findByText('KW 48 · 23 – 29 Nov')).toBeTruthy();
    expect(await screen.findByText('25:19')).toBeTruthy();
    expect(screen.getByText('of 40:00 h')).toBeTruthy();
    expect(screen.getByText('63 %')).toBeTruthy();
    expect(screen.getByText('Remaining 14:41 h')).toBeTruthy();
    expect(screen.getByText('Missing clock-out')).toBeTruthy();
    expect(screen.getByTestId('period-next')).toBeDisabled();
  });

  it('moves to the previous week and back', async () => {
    const server = serve();
    await renderScreen(<HoursScreen />);
    await screen.findByText('25:19');

    await fireEvent.press(screen.getByTestId('period-previous'));
    expect(await screen.findByText('KW 47 · 16 – 22 Nov')).toBeTruthy();
    await waitFor(() => expect(server.calls.some((c) => c.url.includes('date=2026-11-16'))).toBe(true));
    // A past week with nothing recorded lists its days and calls the gap "Missing".
    expect(await screen.findByText('Missing 40:00 h')).toBeTruthy();
    expect(screen.getByTestId('period-next')).toBeEnabled();

    await fireEvent.press(screen.getByTestId('period-next'));
    expect(await screen.findByText('KW 48 · 23 – 29 Nov')).toBeTruthy();
  });

  it('opens a day from the week list', async () => {
    serve();
    await renderScreen(<HoursScreen />);
    await fireEvent.press(await screen.findByTestId('day-2026-11-26'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/hours/day/[date]', params: { date: '2026-11-26' } });
  });

  it('switches to the month calendar with its figures and legend', async () => {
    serve();
    await renderScreen(<HoursScreen />);
    await screen.findByText('25:19');

    await fireEvent.press(screen.getByText('Month'));
    expect(await screen.findByText('November 2026')).toBeTruthy();
    expect(await screen.findByText('139:10')).toBeTruthy();
    expect(screen.getByText('+ 3:15 h')).toBeTruthy();
    expect(screen.getByText('17 of 20')).toBeTruthy();
    expect(screen.getByText('Day off')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('calendar-2026-11-24'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/hours/day/[date]', params: { date: '2026-11-24' } });
  });

  it('shows a skeleton shaped like the week until the first load arrives, then the week', async () => {
    let answer: (response: Response) => void = () => {};
    installFetch({
      'GET /api/v1/me/timesheets/week': () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    });
    await renderScreen(<HoursScreen />);
    expect(screen.getByTestId('hours-loading')).toBeTruthy();
    expect(screen.queryByText('25:19')).toBeNull();

    await act(async () => answer(jsonResponse(200, week48())));
    expect(await screen.findByText('25:19')).toBeTruthy();
    expect(screen.queryByTestId('hours-loading')).toBeNull();
  });

  it('keeps the week on screen, without a skeleton, while it refreshes', async () => {
    let answerRefresh: (response: Response) => void = () => {};
    const server = installFetch({
      'GET /api/v1/me/timesheets/week': () =>
        server.count('GET /api/v1/me/timesheets/week') === 1
          ? jsonResponse(200, week48())
          : new Promise<Response>((resolve) => {
              answerRefresh = resolve;
            }),
    });
    const { client } = await renderScreen(<HoursScreen />);
    await screen.findByText('25:19');

    await act(async () => void client.refetchQueries());
    await waitFor(() => expect(server.count('GET /api/v1/me/timesheets/week')).toBe(2));
    expect(screen.queryByTestId('hours-loading')).toBeNull();
    expect(screen.getByText('25:19')).toBeTruthy();
    await act(async () => answerRefresh(jsonResponse(200, week48())));
  });

  it('shows the month skeleton with the calendar while the month loads', async () => {
    let answerMonth: (response: Response) => void = () => {};
    installFetch({
      'GET /api/v1/me/timesheets/week': () => jsonResponse(200, week48()),
      'GET /api/v1/me/timesheets/month': () =>
        new Promise<Response>((resolve) => {
          answerMonth = resolve;
        }),
    });
    await renderScreen(<HoursScreen />);
    await screen.findByText('25:19');
    await fireEvent.press(screen.getByText('Month'));
    expect(await screen.findByTestId('hours-loading')).toBeTruthy();
    // The period header stays real while only the figures load.
    expect(screen.getByText('November 2026')).toBeTruthy();
    await act(async () => answerMonth(jsonResponse(200, monthOfNovember())));
    expect(await screen.findByText('139:10')).toBeTruthy();
    expect(screen.queryByTestId('hours-loading')).toBeNull();
  });

  it('shows the empty week with a way home', async () => {
    installFetch({ 'GET /api/v1/me/timesheets/week': () => jsonResponse(200, emptyWeekCurrent()) });
    await renderScreen(<HoursScreen />);
    expect(await screen.findByText('No hours yet this week')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hours-go-home'));
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });
});

function emptyWeekCurrent() {
  const week = emptyWeek('2026-11-23');
  return {
    ...week,
    days: week.days.map((d) => ({ ...d, kind: d.dayType === 'WORKDAY' ? 'FUTURE' : 'OFF' })),
  };
}
