import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { installFetch, jsonResponse } from '@/api/__tests__/testServer';
import { missingClockOutDay } from '@/features/hours/__tests__/fixtures';
import { clearTestClients, renderScreen } from '@/features/hours/__tests__/renderScreen';
import { DayDetailsScreen } from '@/features/hours/DayDetailsScreen';

import { CorrectionFormScreen } from '../CorrectionFormScreen';
import type { TimeCorrection } from '../types';

const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), dismissTo: jest.fn() }),
}));
jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
  MOCKS_ENABLED: false,
}));
jest.mock('@/features/profile/api', () => ({
  useMyProfile: () => ({
    data: {
      timeZone: 'Europe/Berlin',
      supervisor: { id: 'sup', name: 'Markus Vogel', phone: '+49 341 1234567' },
    },
  }),
}));

const DAY_PATH = 'GET /api/v1/me/timesheets/days/2026-11-26';
const PREVIEW_PATH = 'POST /api/v1/me/time-corrections/preview';

/** The server preview, answering like S3's: the day's minutes if approved. */
async function previewAnswer(request: Request) {
  const body = (await request.json()) as {
    requested: { startAt: string; endAt: string; breakMinutes: number };
  };
  const span = (Date.parse(body.requested.endAt) - Date.parse(body.requested.startAt)) / 60000;
  return jsonResponse(200, {
    currentWorkedMinutes: 0,
    requestedWorkedMinutes: span - body.requested.breakMinutes,
  });
}

const rejected: TimeCorrection = {
  id: 'aaaaaaaa-0000-4000-8000-000000000001',
  employee: { id: 'e', displayName: 'Arben Krasniqi', employeeNumber: 'FG-2041' },
  date: '2026-11-26',
  sessionId: '11111111-1111-4111-8111-111111111111',
  type: 'MISSING_END',
  reasonCode: 'FORGOT_TO_STOP',
  requested: { startAt: '2026-11-26T06:05:00Z', endAt: '2026-11-26T15:20:00Z', breakMinutes: 45 },
  reviewerProposal: { endAt: '2026-11-26T14:50:00Z' },
  response: 'The site log shows the crew left at 15:50, not 16:20.',
  decidedByName: 'Markus Vogel',
  status: 'REJECTED',
  submittedAt: '2026-11-27T06:31:00Z',
  version: 1,
};

beforeEach(() => {
  mockPush.mockReset();
  mockReplace.mockReset();
});
afterEach(clearTestClients);

describe('day details', () => {
  it('asks for a correction when the clock-out is missing (hours/day-details-missing-clock-out)', async () => {
    installFetch({ [DAY_PATH]: () => jsonResponse(200, missingClockOutDay()) });
    await renderScreen(<DayDetailsScreen date="2026-11-26" />);

    expect(await screen.findByText('No clock-out recorded')).toBeTruthy();
    expect(
      screen.getByText('You started at 07:05 but never stopped. Request a correction so this day counts.'),
    ).toBeTruthy();
    expect(screen.getByText('Incomplete')).toBeTruthy();
    expect(screen.getByText('Clock-out missing')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('day-request-correction'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/hours/correction',
      params: {
        date: '2026-11-26',
        reason: 'FORGOT_TO_STOP',
        sessionId: '11111111-1111-4111-8111-111111111111',
      },
    });
  });

  it('offers to send the request again with the supervisor’s time (field/correction-rejected)', async () => {
    const server = installFetch({
      [DAY_PATH]: () =>
        jsonResponse(
          200,
          missingClockOutDay({ corrections: [{ id: rejected.id, status: 'REJECTED', type: 'MISSING_END' }] }),
        ),
      [`GET /api/v1/me/time-corrections/${rejected.id}`]: () => jsonResponse(200, rejected),
      'POST /api/v1/me/time-corrections': async (request) =>
        jsonResponse(201, { ...rejected, ...(await request.json()), id: 'new-1', status: 'PENDING' }),
    });
    await renderScreen(<DayDetailsScreen date="2026-11-26" />);

    expect(await screen.findByText('Correction not approved')).toBeTruthy();
    expect(
      screen.getByText('Markus Vogel: The site log shows the crew left at 15:50, not 16:20.'),
    ).toBeTruthy();
    expect(screen.getByText('Requested 16:20 · not approved')).toBeTruthy();

    await fireEvent.press(screen.getByText('Request again with 15:50'));
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: '/hours/corrections/[id]',
        params: { id: 'new-1', sent: '1' },
      }),
    );
    const post = server.calls.find((c) => c.method === 'POST');
    expect(await post?.json()).toMatchObject({
      requested: { endAt: '2026-11-26T14:50:00Z', breakMinutes: 45 },
    });
  });
});

describe('correction form', () => {
  it('suggests the crew’s clock-out and shows the server’s new total (hours/request-correction)', async () => {
    const server = installFetch({
      [DAY_PATH]: () => jsonResponse(200, missingClockOutDay()),
      [PREVIEW_PATH]: previewAnswer,
    });
    await renderScreen(<CorrectionFormScreen date="2026-11-26" reason="FORGOT_TO_STOP" />);

    expect(
      await screen.findByText('Suggested: your crew stopped at 16:20. Tap the time to change it.'),
    ).toBeTruthy();
    expect(await screen.findByText('8:30 h', {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText('Markus Vogel reviews your request.')).toBeTruthy();
    expect(await server.calls.find((c) => c.url.endsWith('/preview'))?.json()).toMatchObject({
      type: 'MISSING_END',
      requested: { endAt: '2026-11-26T15:20:00Z', breakMinutes: 45 },
    });
  });

  it('blocks an end before the start (forms/correction-validation)', async () => {
    installFetch({
      [DAY_PATH]: () => jsonResponse(200, missingClockOutDay()),
      [PREVIEW_PATH]: previewAnswer,
    });
    await renderScreen(<CorrectionFormScreen date="2026-11-26" reason="FORGOT_TO_STOP" />);
    const end = await screen.findByTestId('correction-end');

    await fireEvent.changeText(end, '0640');
    await fireEvent(end, 'blur');

    expect(await screen.findByText('The end time must be after the start, 07:05.')).toBeTruthy();
    expect(screen.getByText('–:–– h')).toBeTruthy();
    expect(screen.getByText('Fix the highlighted fields to send the request.')).toBeTruthy();
    expect(screen.getByTestId('correction-submit')).toBeDisabled();
  });

  it('sends the request and opens the result', async () => {
    const server = installFetch({
      [DAY_PATH]: () => jsonResponse(200, missingClockOutDay()),
      [PREVIEW_PATH]: previewAnswer,
      'POST /api/v1/me/time-corrections': async (request) =>
        jsonResponse(201, { ...rejected, ...(await request.json()), id: 'c-9', status: 'PENDING' }),
    });
    await renderScreen(<CorrectionFormScreen date="2026-11-26" reason="FORGOT_TO_STOP" />);
    await screen.findByText('8:30 h', {}, { timeout: 5000 });

    await fireEvent.press(screen.getByTestId('correction-break-plus'));
    await fireEvent.press(screen.getByTestId('correction-submit'));

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: '/hours/corrections/[id]',
        params: { id: 'c-9', sent: '1' },
      }),
    );
    expect(
      await server.calls.find((c) => c.method === 'POST' && c.url.endsWith('/me/time-corrections'))?.json(),
    ).toEqual({
      date: '2026-11-26',
      sessionId: '11111111-1111-4111-8111-111111111111',
      type: 'MISSING_END',
      reasonCode: 'FORGOT_TO_STOP',
      requested: { startAt: '2026-11-26T06:05:00Z', endAt: '2026-11-26T15:20:00Z', breakMinutes: 50 },
    });
  });

  it('puts the server’s field error on the field and other errors in a banner', async () => {
    let answer = jsonResponse(422, {
      code: 'CORRECTION_INVALID',
      reference: 'R-1',
      fieldErrors: [{ field: 'requested.endAt', code: 'INVALID' }],
    });
    installFetch({
      [DAY_PATH]: () => jsonResponse(200, missingClockOutDay()),
      [PREVIEW_PATH]: previewAnswer,
      'POST /api/v1/me/time-corrections': () => answer,
    });
    await renderScreen(<CorrectionFormScreen date="2026-11-26" reason="FORGOT_TO_STOP" />);
    await screen.findByText('8:30 h', {}, { timeout: 5000 });

    await fireEvent.press(screen.getByTestId('correction-submit'));
    expect(await screen.findByText('This value is not valid.')).toBeTruthy();

    answer = jsonResponse(409, { code: 'CONFLICT', reference: 'R-2', fieldErrors: [] });
    await fireEvent.changeText(screen.getByTestId('correction-end'), '1610');
    await fireEvent.press(screen.getByTestId('correction-submit'));
    expect(await screen.findByText('This was changed in the meantime. Refresh and try again.')).toBeTruthy();
  });
});
