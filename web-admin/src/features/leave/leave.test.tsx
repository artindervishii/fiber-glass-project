import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { LeaveCalendar } from '@/features/leave-calendar/LeaveCalendar';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import type { LeaveBalance, LeaveBalanceRow, LeaveCalendar as Calendar, LeaveRequest } from './api';
import { LeaveBalances } from './LeaveBalances';
import { LeaveRequestPage } from './LeaveRequestPage';
import { LeaveRequests } from './LeaveRequests';
import { datesBetween, holidayIndex, isWeekend, leaveBars, windowAround } from './leaveView';

/** Multi-step form flows type and click a lot; under a full parallel run they need more than the 5 s default. */
const LONG_FLOW_MS = 15_000;

/** The address Leave Management reads its view and filters from, and the router it writes them back with. */
const navigation = vi.hoisted(() => ({ search: '', push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: navigation.push, replace: navigation.replace, refresh: vi.fn() }),
  usePathname: () => '/leave',
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

/** Backend calls through the typed client. */
const backend = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }));
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  api: backend,
}));

function reply(data: unknown, status = 200) {
  return { data, error: undefined, response: new Response(null, { status }) };
}

function problem(status: number, code: string) {
  const body = { type: 'about:blank', title: code, status, code, reference: 'REF-2' };
  return { data: undefined, error: body, response: new Response(null, { status }) };
}

function page<T>(items: T[]) {
  return { items, page: 0, size: 20, totalItems: items.length, totalPages: 1 };
}

const dardan = { id: 'e-2', displayName: 'Dardan Berisha', employeeNumber: 'FG-2042' };
const lena = { id: 'e-3', displayName: 'Lena Schulz', employeeNumber: 'FG-2043' };
const crew = { id: 't-4', name: 'Crew 4' };

const annual: LeaveRequest = {
  id: 'l-1',
  requestNumber: 'L-2026-0011',
  employee: dardan,
  type: 'ANNUAL',
  status: 'PENDING',
  startDate: '2026-12-22',
  endDate: '2026-12-23',
  workingDays: 2,
  unpaidDays: 0,
  note: 'Family visit before the holidays.',
  documents: [],
  certificateRequired: false,
  cancellable: true,
  submittedAt: '2026-12-01T15:32:00Z',
  version: 0,
};

const sick: LeaveRequest = {
  ...annual,
  id: 'l-2',
  requestNumber: 'L-2026-0014',
  employee: lena,
  type: 'SICK',
  startDate: '2026-12-10',
  endDate: '2026-12-11',
  note: undefined,
  certificateRequired: true,
  certificateDueOn: '2026-12-14',
  documents: [
    {
      id: 'd-1',
      category: 'MEDICAL_CERTIFICATE',
      contentType: 'image/png',
      fileName: 'AU-Bescheinigung.png',
      sizeBytes: 664,
      uploadedAt: '2026-12-01T15:32:00Z',
    },
  ],
};

const balance: LeaveBalance = {
  employeeId: 'e-2',
  year: 2026,
  entitlementDays: 26,
  carriedOverDays: 0,
  adjustmentDays: 0,
  totalDays: 26,
  usedDays: 0,
  approvedUpcomingDays: 0,
  pendingDays: 2,
  remainingDays: 24,
  version: 3,
};

const calendar: Calendar = {
  from: '2026-12-20',
  to: '2026-12-25',
  page: 0,
  size: 100,
  totalItems: 2,
  totalPages: 1,
  holidays: [{ region: 'DE-SN', holidays: [{ date: '2026-12-25', name: '1. Weihnachtstag' }] }],
  items: [
    {
      employee: dardan,
      team: crew,
      holidayRegion: 'DE-SN',
      days: [
        { date: '2026-12-22', leaveRequestId: 'l-1', paid: true, status: 'PENDING', type: 'ANNUAL' },
        { date: '2026-12-23', leaveRequestId: 'l-1', paid: true, status: 'PENDING', type: 'ANNUAL' },
      ],
    },
    {
      employee: lena,
      team: crew,
      holidayRegion: 'DE-SN',
      days: ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'].map((date) => ({
        date,
        leaveRequestId: 'l-9',
        paid: true,
        status: 'APPROVED' as const,
        type: 'ANNUAL' as const,
      })),
    },
  ],
};

function access(permissions: Access['permissions']): Access {
  return { userId: 'u-1', employeeId: 'e-9', roles: ['ADMIN'], canUseDashboard: true, permissions };
}

const manager = access([
  { code: 'leave.read', scope: 'ALL' },
  { code: 'leave.approve', scope: 'ALL' },
  { code: 'leave.balances.manage', scope: 'ALL' },
]);
const hr = access([
  { code: 'leave.read', scope: 'ALL' },
  { code: 'leave.approve', scope: 'ALL' },
  { code: 'documents.medical.read', scope: 'ALL' },
]);

function renderAs(user: Access, ui: ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <AccessProvider access={user}>{ui}</AccessProvider>
    </QueryClientProvider>,
  );
}

/** The backend as the detail page sees it. */
function serveRequest(request: LeaveRequest) {
  backend.GET.mockImplementation(async (path: string) => {
    if (path === '/api/v1/leave-requests/{leaveRequestId}') return reply(request);
    if (path === '/api/v1/employees/{employeeId}/leave-balances/{year}') return reply(balance);
    if (path === '/api/v1/leave-calendar') return reply(calendar);
    return reply(page([request]));
  });
}

beforeEach(() => {
  backend.GET.mockReset();
  backend.POST.mockReset();
  navigation.push.mockReset();
  navigation.replace.mockReset();
  navigation.search = '';
});

describe('leave view', () => {
  it('lists the days of a period and marks weekends', () => {
    expect(datesBetween('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(isWeekend('2026-12-26')).toBe(true);
    expect(isWeekend('2026-12-28')).toBe(false);
  });

  it('pads a request by two days and keeps the window within one calendar call', () => {
    expect(windowAround('2026-12-22', '2026-12-23')).toEqual({ from: '2026-12-20', to: '2026-12-25' });
    expect(windowAround('2026-12-29', '2027-03-31')).toEqual({ from: '2026-12-27', to: '2027-02-26' });
  });

  it('groups leave days into one bar per request, from its first to its last day', () => {
    expect(leaveBars(calendar.items[1]!.days)).toEqual([
      {
        leaveRequestId: 'l-9',
        type: 'ANNUAL',
        status: 'APPROVED',
        paid: true,
        from: '2026-12-21',
        to: '2026-12-24',
      },
    ]);
    expect(holidayIndex(calendar).get('DE-SN')?.get('2026-12-25')).toBe('1. Weihnachtstag');
  });
});

describe('Leave Management list', () => {
  it('explains that the role has no leave permission', () => {
    renderAs(access([{ code: 'employees.read', scope: 'TEAM' }]), <LeaveRequests />);
    expect(
      screen.getByRole('heading', { name: 'You do not have access to Leave Management' }),
    ).toBeInTheDocument();
    expect(backend.GET).not.toHaveBeenCalled();
  });

  it('lists waiting requests with the counts of today and opens one', async () => {
    backend.GET.mockImplementation(
      async (path: string, init: { params: { query: Record<string, unknown> } }) => {
        if (path === '/api/v1/dashboard/overview') {
          return reply({
            generatedAt: '2026-12-01T10:00:00Z',
            leave: { onLeaveToday: 3, onLeaveNext7Days: 5 },
          });
        }
        if (path === '/api/v1/teams') return reply(page([]));
        if (init.params.query.size === 1) return reply({ ...page([]), totalItems: 2 });
        return reply(page([annual, sick]));
      },
    );
    const user = userEvent.setup();
    renderAs(manager, <LeaveRequests />);

    const row = (await screen.findByText('Dardan Berisha')).closest('tr')!;
    expect(within(row).getByText('Annual leave')).toBeInTheDocument();
    expect(within(row).getByText('2')).toBeInTheDocument();
    // Without documents.medical.read the certificate column never reveals what was uploaded.
    const sickRow = screen.getByText('Lena Schulz').closest('tr')!;
    expect(within(sickRow).getByText('Restricted')).toBeInTheDocument();
    expect(await screen.findByText('3')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();

    await user.click(row);
    expect(navigation.push).toHaveBeenCalledWith('/leave/l-1');
  });

  it('tells a certificate that is overdue from one still to come', async () => {
    const late = { ...sick, id: 'l-3', documents: [], certificateDueOn: '2020-01-06' };
    const coming = {
      ...sick,
      id: 'l-4',
      employee: { id: 'e-1', displayName: 'Dardan Berisha', employeeNumber: 'FG-2042' },
      documents: [],
      certificateDueOn: '2099-01-05',
    };
    backend.GET.mockImplementation(
      async (path: string, init: { params: { query: Record<string, unknown> } }) => {
        if (path === '/api/v1/dashboard/overview') return reply({ generatedAt: '2026-12-01T10:00:00Z' });
        if (path === '/api/v1/teams') return reply(page([]));
        if (init.params.query.size === 1) return reply({ ...page([]), totalItems: 2 });
        return reply(page([late, coming]));
      },
    );
    renderAs(hr, <LeaveRequests />);

    const lateRow = (await screen.findByText('Lena Schulz')).closest('tr')!;
    expect(within(lateRow).getByText(/^Overdue since /)).toBeInTheDocument();
    const comingRow = screen.getByText('Dardan Berisha').closest('tr')!;
    expect(within(comingRow).getByText(/^Due /)).toBeInTheDocument();
  });

  it('opens the view, filters, page and sort of a shared link and keeps changes in the address', async () => {
    navigation.search =
      'view=APPROVED&team=t-4&type=SICK&employee=e-3&from=2026-12-01&to=2026-12-31&page=1&sort=startDate,asc';
    const lists: Record<string, unknown>[] = [];
    backend.GET.mockImplementation(
      async (path: string, init: { params: { query?: Record<string, unknown> } }) => {
        if (path === '/api/v1/dashboard/overview') return reply({ generatedAt: '2026-12-01T10:00:00Z' });
        if (path === '/api/v1/teams') return reply(page([crew]));
        if (path === '/api/v1/employees/{employeeId}') return reply(lena);
        if (init.params.query?.size === 1) return reply({ ...page([]), totalItems: 0 });
        lists.push(init.params.query ?? {});
        return reply(page([{ ...sick, status: 'APPROVED' }]));
      },
    );
    const user = userEvent.setup();
    renderAs(manager, <LeaveRequests />);

    // The address keeps only the employee's ID; the chip looks the name up.
    expect(await screen.findByRole('button', { name: /Employee.*Lena Schulz/ })).toBeInTheDocument();
    expect(lists[0]).toMatchObject({
      status: 'APPROVED',
      type: 'SICK',
      teamId: 't-4',
      employeeId: 'e-3',
      from: '2026-12-01',
      to: '2026-12-31',
      page: 1,
      sort: ['startDate,asc'],
    });

    // Another view keeps the filters and starts again on the first page with its own order.
    await user.click(screen.getByRole('tab', { name: /Rejected/ }));
    expect(navigation.replace).toHaveBeenCalledWith(
      '/leave?view=REJECTED&team=t-4&type=SICK&employee=e-3&from=2026-12-01&to=2026-12-31',
      { scroll: false },
    );
  });
});

describe('Leave request details', () => {
  it('shows the balance after approved and pending leave and who else is off', async () => {
    serveRequest(annual);
    renderAs(manager, <LeaveRequestPage id="l-1" />);

    expect(await screen.findByText('Remaining after approved and pending leave')).toBeInTheDocument();
    expect(screen.getByText('24 days')).toBeInTheDocument();
    expect(await screen.findByText('Crew 4 availability', { exact: false })).toBeInTheDocument();
    const others = screen.getByText('Also off in this period').parentElement!;
    expect(within(others).getByText('Lena Schulz')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Dardan Berisha: Annual leave, pending/ })).toHaveAttribute(
      'href',
      '/leave/l-1',
    );
  });

  it('approves with an optional message', async () => {
    serveRequest(annual);
    const approved: LeaveRequest = {
      ...annual,
      status: 'APPROVED',
      decidedAt: '2026-12-01T16:00:00Z',
      decidedByName: 'Test admin',
      version: 1,
    };
    backend.POST.mockImplementation(async () => {
      serveRequest(approved);
      return reply(approved);
    });
    const user = userEvent.setup();
    renderAs(manager, <LeaveRequestPage id="l-1" />);

    await user.click(await screen.findByRole('button', { name: 'Approve leave' }));
    const dialog = await screen.findByRole('dialog', { name: 'Approve this leave?' });
    await user.click(within(dialog).getByRole('button', { name: 'Approve leave' }));
    await waitFor(() =>
      expect(backend.POST).toHaveBeenCalledWith('/api/v1/leave-requests/{leaveRequestId}/approve', {
        params: { path: { leaveRequestId: 'l-1' } },
        body: {},
      }),
    );
    expect(await screen.findByText('Approved by Test admin')).toBeInTheDocument();
  });

  it(
    'asks for a reason before rejecting, and offers a reload when the request changed',
    async () => {
      serveRequest(annual);
      backend.POST.mockResolvedValue(problem(409, 'CONFLICT'));
      const user = userEvent.setup();
      renderAs(manager, <LeaveRequestPage id="l-1" />);

      await user.click(await screen.findByRole('button', { name: 'Reject' }));
      const dialog = await screen.findByRole('dialog', { name: 'Reject this leave request?' });
      await user.click(within(dialog).getByRole('button', { name: 'Reject request' }));
      expect(within(dialog).getByText('Say why, so the employee knows what to change.')).toBeInTheDocument();
      expect(backend.POST).not.toHaveBeenCalled();

      await user.type(within(dialog).getByRole('textbox'), 'The crew is short that week.');
      await user.click(within(dialog).getByRole('button', { name: 'Reject request' }));
      await waitFor(() =>
        expect(backend.POST).toHaveBeenCalledWith('/api/v1/leave-requests/{leaveRequestId}/reject', {
          params: { path: { leaveRequestId: 'l-1' } },
          body: { response: 'The crew is short that week.' },
        }),
      );
      expect(
        await screen.findByRole('dialog', { name: 'This request was already decided' }),
      ).toBeInTheDocument();
    },
    LONG_FLOW_MS,
  );

  it('keeps the certificate restricted without the medical permission', async () => {
    serveRequest({ ...sick, documents: [] });
    renderAs(manager, <LeaveRequestPage id="l-2" />);

    expect(await screen.findByText('Restricted document')).toBeInTheDocument();
    expect(screen.getByText('You can still plan the team')).toBeInTheDocument();
    expect(screen.getByText(/14 Dec/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Download' })).not.toBeInTheDocument();
  });

  it('downloads the certificate through the dashboard server, never from a cache', async () => {
    serveRequest(sick);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(new Blob(['png']), {
        status: 200,
        headers: { 'content-disposition': 'attachment; filename="AU-Bescheinigung.png"' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const createObjectURL = vi.fn(() => 'blob:certificate');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const user = userEvent.setup();
    renderAs(hr, <LeaveRequestPage id="l-2" />);

    expect(await screen.findByText('Sensitive document')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Download' }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/backend/api/v1/documents/d-1/content', {
        credentials: 'same-origin',
        cache: 'no-store',
      }),
    );
    expect(createObjectURL).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('Leave balances', () => {
  const row: LeaveBalanceRow = {
    employee: dardan,
    team: crew,
    year: 2026,
    entitlementDays: 26,
    carriedOverDays: 0,
    adjustmentDays: 0,
    totalDays: 26,
    usedDays: 0,
    approvedUpcomingDays: 0,
    pendingDays: 2,
    remainingDays: 24,
    version: 3,
  };

  it('deducts days with a reason and the balance version', async () => {
    backend.GET.mockImplementation(async (path: string) => {
      if (path === '/api/v1/employees/{employeeId}/leave-balances/{year}/adjustments') return reply([]);
      if (path === '/api/v1/teams') return reply(page([]));
      return reply(page([row]));
    });
    backend.POST.mockResolvedValue(reply({ ...balance, adjustmentDays: -2, remainingDays: 22, version: 4 }));
    const user = userEvent.setup();
    renderAs(manager, <LeaveBalances />);

    await user.click(await screen.findByRole('button', { name: 'Adjust the balance of Dardan Berisha' }));
    const dialog = await screen.findByRole('dialog', { name: 'Adjust leave balance' });
    await user.click(within(dialog).getByRole('radio', { name: 'Deduct days' }));
    await user.type(within(dialog).getByRole('textbox', { name: /Days/ }), '2');
    await user.click(within(dialog).getByRole('button', { name: 'Save adjustment' }));
    expect(
      within(dialog).getByText('Say why the balance changes. It is kept in the audit log.'),
    ).toBeInTheDocument();
    expect(backend.POST).not.toHaveBeenCalled();

    await user.type(within(dialog).getByRole('textbox', { name: /Reason/ }), 'Booked twice in March.');
    await user.click(within(dialog).getByRole('button', { name: 'Save adjustment' }));
    await waitFor(() =>
      expect(backend.POST).toHaveBeenCalledWith(
        '/api/v1/employees/{employeeId}/leave-balances/{year}/adjustments',
        {
          params: { path: { employeeId: 'e-2', year: 2026 } },
          body: { days: -2, reason: 'Booked twice in March.', version: 3 },
        },
      ),
    );
  });

  it('hides adjusting without the permission to manage balances', async () => {
    backend.GET.mockResolvedValue(reply(page([row])));
    renderAs(access([{ code: 'leave.read', scope: 'TEAM' }]), <LeaveBalances />);
    expect(await screen.findByText('Dardan Berisha')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Adjust the balance/ })).not.toBeInTheDocument();
  });
});

describe('Leave Calendar', () => {
  it('draws one bar per request in team groups and opens who is available on a day', async () => {
    backend.GET.mockImplementation(async (path: string) =>
      path === '/api/v1/leave-calendar' ? reply(calendar) : reply(page([])),
    );
    const user = userEvent.setup();
    renderAs(manager, <LeaveCalendar />);

    expect(await screen.findByRole('link', { name: /Lena Schulz: Annual leave, approved/ })).toHaveAttribute(
      'href',
      '/leave/l-9',
    );
    expect(screen.getByRole('button', { name: /Crew 4/, expanded: true })).toBeInTheDocument();
    expect(screen.getByText(/1\. Weihnachtstag/)).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Show pending' }));
    expect(
      screen.queryByRole('link', { name: /Dardan Berisha: Annual leave, pending/ }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Who is available in Crew 4?' }));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText('Not on leave')).toBeInTheDocument();
  });
});
