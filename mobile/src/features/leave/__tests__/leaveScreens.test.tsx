import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { installFetch, jsonResponse, problemResponse } from '@/api/__tests__/testServer';
import { useToastStore } from '@/components';
import { useSessionStore } from '@/features/auth';
import { clearTestClients, freezeToday, renderScreen } from '@/features/hours/__tests__/renderScreen';
import { palettes } from '@/theme';

import { resetQueueMemoryForTests } from '../certificates/certificateQueue';
import { takePhoto } from '../certificates/pickers';
import { LeaveDetailsScreen } from '../LeaveDetailsScreen';
import { LeaveOverviewScreen } from '../LeaveOverviewScreen';
import { NewLeaveRequestScreen } from '../NewLeaveRequestScreen';
import type { LeaveBalance, LeavePreview, LeaveRequest } from '../types';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack, dismissTo: jest.fn() }),
}));
jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
}));
jest.mock('@/features/profile/api', () => ({
  useMyProfile: () => ({
    data: {
      timeZone: 'Europe/Berlin',
      supervisor: { id: 'sup', name: 'Markus Vogel', phone: '+49 341 1234567' },
    },
  }),
}));
jest.mock('../certificates/pickers', () => ({
  takePhoto: jest.fn(),
  choosePhoto: jest.fn(),
  chooseDocument: jest.fn(),
  PickerPermissionError: class extends Error {},
}));
jest.mock('../certificates/viewer', () => ({ openDocument: jest.fn(), clearViewedDocuments: jest.fn() }));
jest.mock('../certificates/fileStore', () => ({ storePrivateCopy: jest.fn(), deletePrivateCopy: jest.fn() }));
jest.mock('../certificates/uploader', () => ({ uploadCertificate: jest.fn(), attachCertificate: jest.fn() }));

const balance: LeaveBalance = {
  employeeId: 'emp-1',
  year: 2026,
  entitlementDays: 26,
  carriedOverDays: 2,
  adjustmentDays: 0,
  totalDays: 28,
  usedDays: 15,
  approvedUpcomingDays: 6,
  pendingDays: 1,
  remainingDays: 6,
  version: 0,
};

function leave(overrides: Partial<LeaveRequest>): LeaveRequest {
  return {
    id: '5d0e0000-0000-4000-8000-000000000001',
    employee: { id: 'emp-1', displayName: 'Arben Krasniqi', employeeNumber: 'FG-2041' },
    requestNumber: 'L-2026-0418',
    type: 'ANNUAL',
    startDate: '2026-12-04',
    endDate: '2026-12-04',
    status: 'PENDING',
    workingDays: 1,
    unpaidDays: 0,
    submittedAt: '2026-11-20T16:42:00Z',
    cancellable: true,
    certificateRequired: false,
    documents: [],
    reviewerName: 'Markus Vogel',
    version: 0,
    ...overrides,
  };
}

function preview(overrides: Partial<LeavePreview> = {}): LeavePreview {
  return {
    workingDays: 5,
    excludedDates: [],
    balanceBefore: 6,
    balanceAfter: 1,
    shortfallDays: 0,
    overlapping: [],
    certificateRequired: false,
    ...overrides,
  };
}

beforeEach(() => {
  freezeToday(new Date(2026, 10, 30, 12, 20));
  mockReplace.mockReset();
  mockPush.mockReset();
  mockBack.mockReset();
  resetQueueMemoryForTests();
  useSessionStore.setState({
    status: 'signedIn',
    user: { id: 'user-1', displayName: 'Arben', language: 'en' },
  });
});
afterEach(() => {
  clearTestClients();
  jest.useRealTimers();
});

describe('leave overview', () => {
  it('shows the balance and splits upcoming from history (leave/overview)', async () => {
    installFetch({
      'GET /api/v1/me/leave/balance': () => jsonResponse(200, balance),
      'GET /api/v1/me/leave-requests': () =>
        jsonResponse(200, {
          items: [
            leave({
              id: 'a',
              startDate: '2026-12-23',
              endDate: '2026-12-31',
              status: 'APPROVED',
              workingDays: 6,
            }),
            leave({ id: 'b' }),
            leave({
              id: 'c',
              type: 'UNPAID',
              startDate: '2026-06-19',
              endDate: '2026-06-19',
              status: 'REJECTED',
            }),
          ],
          page: 0,
          size: 50,
          totalItems: 3,
          totalPages: 1,
        }),
    });
    await renderScreen(<LeaveOverviewScreen />);
    expect(await screen.findByText('days of 28')).toBeTruthy();
    expect(screen.getByText('Annual leave 2026 · remaining')).toBeTruthy();
    expect(await screen.findByText('23 – 31 Dec · 6 days')).toBeTruthy();
    expect(screen.getByText('Fri, 4 Dec · 1 day')).toBeTruthy();
    expect(screen.getByText('Rejected')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('leave-row-b'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/leave/[id]', params: { id: 'b' } });
  });

  it('shows balance and list placeholders until each part arrives, then the content', async () => {
    let answerBalance: (response: Response) => void = () => {};
    let answerList: (response: Response) => void = () => {};
    installFetch({
      'GET /api/v1/me/leave/balance': () =>
        new Promise<Response>((resolve) => {
          answerBalance = resolve;
        }),
      'GET /api/v1/me/leave-requests': () =>
        new Promise<Response>((resolve) => {
          answerList = resolve;
        }),
    });
    await renderScreen(<LeaveOverviewScreen />);
    expect(screen.getByTestId('leave-balance-loading')).toBeTruthy();
    expect(screen.getByTestId('leave-requests-loading')).toBeTruthy();

    await act(async () => answerBalance(jsonResponse(200, balance)));
    expect(await screen.findByText('days of 28')).toBeTruthy();
    expect(screen.queryByTestId('leave-balance-loading')).toBeNull();
    // The list still loads on its own.
    expect(screen.getByTestId('leave-requests-loading')).toBeTruthy();

    await act(async () =>
      answerList(
        jsonResponse(200, { items: [leave({ id: 'b' })], page: 0, size: 50, totalItems: 1, totalPages: 1 }),
      ),
    );
    expect(await screen.findByTestId('leave-row-b')).toBeTruthy();
    expect(screen.queryByTestId('leave-requests-loading')).toBeNull();
  });

  it('shows the empty state (leave/no-requests)', async () => {
    installFetch({
      'GET /api/v1/me/leave/balance': () => jsonResponse(200, balance),
      'GET /api/v1/me/leave-requests': () =>
        jsonResponse(200, { items: [], page: 0, size: 50, totalItems: 0, totalPages: 0 }),
    });
    await renderScreen(<LeaveOverviewScreen />);
    expect(await screen.findByText('No leave requests yet')).toBeTruthy();
  });
});

describe('new leave request', () => {
  it('asks for the end date before sending (forms/leave-validation)', async () => {
    const server = installFetch({ 'GET /api/v1/me/leave/balance': () => jsonResponse(200, balance) });
    await renderScreen(<NewLeaveRequestScreen initialFrom="2026-12-14" />);
    expect(await screen.findByText('6 days available')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('leave-submit'));
    expect(await screen.findByText('Choose an end date to continue.')).toBeTruthy();
    expect(server.count('POST /api/v1/me/leave-requests')).toBe(0);
  });

  it('previews working days and the balance after the request (leave/new-request)', async () => {
    installFetch({
      'GET /api/v1/me/leave/balance': () => jsonResponse(200, balance),
      'POST /api/v1/me/leave-requests/preview': () =>
        jsonResponse(
          200,
          preview({
            excludedDates: [{ date: '2026-12-25', reason: 'HOLIDAY', holidayName: '1. Weihnachtstag' }],
          }),
        ),
      'POST /api/v1/me/leave-requests': async (request) =>
        jsonResponse(201, leave({ id: 'new', ...(await request.json()), workingDays: 5 })),
    });
    await renderScreen(<NewLeaveRequestScreen initialFrom="2026-12-14" initialTo="2026-12-18" />);

    expect(await screen.findByText('working days')).toBeTruthy();
    expect(screen.getByText('6 days now · 1 day after this request')).toBeTruthy();
    expect(screen.getByText('Not counted: 25 Dec (1. Weihnachtstag).')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('leave-submit'));
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({ pathname: '/leave/sent/[id]', params: { id: 'new' } }),
    );
  });

  it('greys out the days off of the month on show in the date sheet (leave/date-picker)', async () => {
    const server = installFetch({
      'GET /api/v1/me/leave/balance': () => jsonResponse(200, balance),
      'POST /api/v1/me/leave-requests/preview': () => jsonResponse(200, preview()),
      'GET /api/v1/me/timesheets/month': () =>
        jsonResponse(200, {
          month: '2026-12',
          days: [
            { date: '2026-12-18', dayType: 'WORKDAY' },
            { date: '2026-12-19', dayType: 'WEEKEND' },
            { date: '2026-12-25', dayType: 'HOLIDAY', holidayName: '1. Weihnachtstag' },
          ],
        }),
    });
    await renderScreen(<NewLeaveRequestScreen initialFrom="2026-12-14" initialTo="2026-12-18" />);
    expect(server.count('GET /api/v1/me/timesheets/month')).toBe(0);

    await fireEvent.press(screen.getByTestId('leave-from'));
    const color = (day: string) =>
      StyleSheet.flatten(screen.getByText(day).props.style as Parameters<typeof StyleSheet.flatten>[0])
        ?.color;
    await waitFor(() => expect(color('25')).toBe(palettes.light.textTertiary));
    expect(color('19')).toBe(palettes.light.textTertiary);
    expect(color('21')).toBe(palettes.light.textPrimary);
    const monthRequest = server.calls.find((call) => call.url.includes('/me/timesheets/month'));
    expect(new URL(monthRequest?.url ?? 'http://x').searchParams.get('month')).toBe('2026-12');
  });

  it('offers the shorter range or unpaid days when the balance is short (leave/insufficient-balance)', async () => {
    const server = installFetch({
      'GET /api/v1/me/leave/balance': () => jsonResponse(200, balance),
      'POST /api/v1/me/leave-requests/preview': async (request) => {
        const body = (await request.json()) as { endDate: string };
        return jsonResponse(
          200,
          body.endDate === '2026-12-18'
            ? preview({ workingDays: 10, balanceAfter: 0, shortfallDays: 4, shortenedEndDate: '2026-12-14' })
            : preview({ workingDays: 6, balanceAfter: 0 }),
        );
      },
      'POST /api/v1/me/leave-requests': async (request) =>
        jsonResponse(201, leave({ id: 'unpaid', ...(await request.json()), unpaidDays: 4 })),
    });
    await renderScreen(<NewLeaveRequestScreen initialFrom="2026-12-07" initialTo="2026-12-18" />);

    expect(await screen.findByText('Not enough annual leave')).toBeTruthy();
    expect(
      screen.getByText(
        'You asked for 10 working days and have 6 left. Shorten the dates or take the other 4 as unpaid leave.',
      ),
    ).toBeTruthy();
    expect(screen.getByTestId('leave-submit')).toBeDisabled();
    expect(screen.getByText('Shorten to 6 days · 7 – 14 Dec')).toBeTruthy();

    await fireEvent.press(screen.getByText('Request 4 days as Unpaid Leave'));
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({ pathname: '/leave/sent/[id]', params: { id: 'unpaid' } }),
    );
    const sent = server.calls.find((c) => c.method === 'POST' && c.url.endsWith('/me/leave-requests'));
    expect(await sent?.json()).toMatchObject({
      startDate: '2026-12-07',
      endDate: '2026-12-18',
      takeShortfallAsUnpaid: true,
    });
  });

  it('shortens the range to what the balance allows', async () => {
    installFetch({
      'GET /api/v1/me/leave/balance': () => jsonResponse(200, balance),
      'POST /api/v1/me/leave-requests/preview': async (request) => {
        const body = (await request.json()) as { endDate: string };
        return jsonResponse(
          200,
          body.endDate === '2026-12-18'
            ? preview({ workingDays: 10, balanceAfter: 0, shortfallDays: 4, shortenedEndDate: '2026-12-14' })
            : preview({ workingDays: 6, balanceAfter: 0 }),
        );
      },
    });
    await renderScreen(<NewLeaveRequestScreen initialFrom="2026-12-07" initialTo="2026-12-18" />);
    await fireEvent.press(await screen.findByTestId('leave-shorten'));
    expect(await screen.findByText('Mon, 14 Dec')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Not enough annual leave')).toBeNull());
    expect(screen.getByTestId('leave-submit')).toBeEnabled();
  });

  it('across New Year counts the days both years cover, as the server does', async () => {
    // 29 Dec – 12 Feb: 3 days in 2026 (21 left) and 30 in 2027 (26 left) → 4 short, 29 covered.
    installFetch({
      'GET /api/v1/me/leave/balance': () => jsonResponse(200, balance),
      'POST /api/v1/me/leave-requests/preview': () =>
        jsonResponse(
          200,
          preview({
            workingDays: 33,
            balanceBefore: 21,
            balanceAfter: 18,
            shortfallDays: 4,
            shortenedEndDate: '2027-02-08',
          }),
        ),
    });
    await renderScreen(<NewLeaveRequestScreen initialFrom="2026-12-29" initialTo="2027-02-12" />);
    expect(
      await screen.findByText(
        'You asked for 33 working days and have 29 left. Shorten the dates or take the other 4 as unpaid leave.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Shorten to 29 days · 29 Dec – 8 Feb')).toBeTruthy();
  });

  it('explains an overlap the server found on sending', async () => {
    installFetch({
      'GET /api/v1/me/leave/balance': () => jsonResponse(200, balance),
      'POST /api/v1/me/leave-requests/preview': () => jsonResponse(200, preview()),
      'POST /api/v1/me/leave-requests': () => problemResponse(409, 'LEAVE_OVERLAP'),
    });
    await renderScreen(<NewLeaveRequestScreen initialFrom="2026-12-14" initialTo="2026-12-18" />);
    await screen.findByText('working days');
    await fireEvent.press(screen.getByTestId('leave-submit'));
    expect(await screen.findByText('You already have leave on some of these days.')).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('asks for the certificate on sick leave and allows sending without it (leave/sick-leave)', async () => {
    installFetch({
      'GET /api/v1/me/leave/balance': () => jsonResponse(200, balance),
      'POST /api/v1/me/leave-requests/preview': () =>
        jsonResponse(200, preview({ workingDays: 3, certificateRequired: true })),
      'POST /api/v1/me/leave-requests': async (request) =>
        jsonResponse(201, leave({ id: 'sick', ...(await request.json()), certificateRequired: true })),
    });
    await renderScreen(
      <NewLeaveRequestScreen initialType="SICK" initialFrom="2026-11-30" initialTo="2026-12-02" />,
    );
    expect(await screen.findByText('3 working days')).toBeTruthy();
    expect(screen.getByText('Add your certificate')).toBeTruthy();
    expect(screen.getByText('You can also hand it in later from the request.')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('leave-submit'));
    // Sent without a certificate: the details say it is still needed.
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({ pathname: '/leave/[id]', params: { id: 'sick' } }),
    );
  });
});

describe('leave details', () => {
  const path = (id: string) => `GET /api/v1/me/leave-requests/${id}`;

  it('cancels a pending request after confirming (leave/cancel-dialog)', async () => {
    const pending = leave({ note: 'Moving to the new flat that day.' });
    installFetch({
      [path(pending.id)]: () => jsonResponse(200, pending),
      [`POST /api/v1/me/leave-requests/${pending.id}/cancel`]: () =>
        jsonResponse(200, { ...pending, status: 'CANCELLED', cancellable: false }),
    });
    await renderScreen(<LeaveDetailsScreen id={pending.id} />);
    expect(await screen.findByText('Request no. L-2026-0418')).toBeTruthy();
    expect(screen.getByText('Fri, 4 Dec 2026')).toBeTruthy();
    expect(screen.getByText('No response yet.')).toBeTruthy();
    expect(screen.getByText('You can cancel while the request is pending.')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('leave-cancel'));
    expect(
      await screen.findByText(
        'Annual leave on Fri, 4 Dec 2026 (1 working day). Markus Vogel is notified and the day goes back to your balance.',
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getAllByText('Cancel Request').at(-1)!);
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(useToastStore.getState().current?.message).toBe('Request cancelled');
  });

  it('offers other dates after a rejection (field/leave-rejected)', async () => {
    const rejected = leave({
      type: 'UNPAID',
      status: 'REJECTED',
      cancellable: false,
      decidedAt: '2026-06-18T14:05:00Z',
      decidedByName: 'Markus Vogel',
      response: 'Sorry, not possible. Lot 2 is handed over that day.',
    });
    installFetch({ [path(rejected.id)]: () => jsonResponse(200, rejected) });
    await renderScreen(<LeaveDetailsScreen id={rejected.id} />);
    expect(await screen.findByText('Sorry, not possible. Lot 2 is handed over that day.')).toBeTruthy();
    expect(screen.queryByTestId('leave-cancel')).toBeNull();
    await fireEvent.press(screen.getByText('Request other dates'));
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/leave/new', params: { type: 'UNPAID' } });
    expect(screen.getByText('Call Markus Vogel')).toBeTruthy();
  });

  it('asks for a missing sick certificate with its due date (field/certificate-missing)', async () => {
    const sick = leave({
      type: 'SICK',
      startDate: '2026-11-30',
      endDate: '2026-12-02',
      workingDays: 3,
      certificateRequired: true,
      certificateDueOn: '2026-12-03',
      cancellable: false,
    });
    installFetch({ [path(sick.id)]: () => jsonResponse(200, sick) });
    await renderScreen(<LeaveDetailsScreen id={sick.id} />);
    expect(await screen.findByText('Certificate still needed')).toBeTruthy();
    expect(screen.getByText('Hand it in by Thu, 3 Dec so these days count as sick leave.')).toBeTruthy();
    expect(screen.getByText('No signal? Photos are kept on this device and sent later.')).toBeTruthy();
  });

  it('confirms a received photo with who it went to, Retake and Add page (field/certificate-added)', async () => {
    const sick = leave({
      type: 'SICK',
      startDate: '2026-11-30',
      endDate: '2026-12-02',
      workingDays: 3,
      certificateRequired: true,
      cancellable: false,
      documents: [
        {
          id: '0d0c0000-0000-4000-8000-000000000001',
          category: 'MEDICAL_CERTIFICATE',
          contentType: 'image/jpeg',
          fileName: 'certificate_30-11.jpg',
          sizeBytes: 1887437,
          uploadedAt: '2026-11-30T10:41:00Z',
        },
      ],
    });
    installFetch({ [path(sick.id)]: () => jsonResponse(200, sick) });
    await renderScreen(<LeaveDetailsScreen id={sick.id} />);
    expect(await screen.findByText('Certificate received')).toBeTruthy();
    expect(screen.getByText('Sent to Markus Vogel today at 11:41.')).toBeTruthy();
    expect(screen.getByText('Photo · 1.8 MB')).toBeTruthy();
    fireEvent.press(screen.getByTestId('certificate-retake'));
    expect(jest.mocked(takePhoto)).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('certificate-add-page')).toBeTruthy();
  });

  it('offers no Retake when the certificate handed in is a PDF', async () => {
    const sick = leave({
      type: 'SICK',
      certificateRequired: true,
      cancellable: false,
      documents: [
        {
          id: '0d0c0000-0000-4000-8000-000000000002',
          category: 'MEDICAL_CERTIFICATE',
          contentType: 'application/pdf',
          fileName: 'attest.pdf',
          sizeBytes: 248311,
          uploadedAt: '2026-11-30T10:41:00Z',
        },
      ],
    });
    installFetch({ [path(sick.id)]: () => jsonResponse(200, sick) });
    await renderScreen(<LeaveDetailsScreen id={sick.id} />);
    expect(await screen.findByText('Certificate received')).toBeTruthy();
    expect(screen.queryByTestId('certificate-retake')).toBeNull();
    expect(screen.getByTestId('certificate-add-page')).toBeTruthy();
  });
});
