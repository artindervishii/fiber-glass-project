import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import type { DaySummary, WeekReview } from './api';
import { dayCellVariant } from './DayCell';
import { ApproveDialog, ClarifyDialog } from './ReviewDialogs';
import { TimeEntryPage } from './TimeEntryPage';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/working-hours/e-2',
  useSearchParams: () => new URLSearchParams('date=2026-10-07'),
}));

/** Backend calls through the typed client. */
const backend = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }));
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  api: backend,
}));

const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() }));
vi.mock('@/components/feedback/Toaster', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/feedback/Toaster')>()),
  notify: toasts,
}));

function reply(data: unknown, status = 200) {
  return { data, error: undefined, response: new Response(null, { status }) };
}

function problem(status: number, code: string) {
  return {
    data: undefined,
    error: { type: 'about:blank', title: code, status, code, reference: 'ref-7', fieldErrors: [] },
    response: new Response(null, { status }),
  };
}

function day(overrides: Partial<DaySummary>): DaySummary {
  return {
    date: '2026-11-24',
    dayType: 'WORKDAY',
    kind: 'RECORDED',
    inProgress: false,
    statuses: [],
    workedMinutes: 0,
    breakMinutes: 0,
    creditedMinutes: 0,
    targetMinutes: 480,
    ...overrides,
  };
}

describe('how a day looks in the week grid', () => {
  it('shows a missing clock-out before anything else on that day', () => {
    expect(dayCellVariant(day({ statuses: ['MISSING_CLOCK_OUT', 'NEEDS_REVIEW'], workedMinutes: 300 }))).toBe(
      'missingClockOut',
    );
  });

  it('marks a pending correction or an event to review', () => {
    expect(dayCellVariant(day({ statuses: ['CORRECTION_PENDING'], workedMinutes: 465 }))).toBe('pending');
    expect(dayCellVariant(day({ statuses: ['NEEDS_REVIEW'] }))).toBe('pending');
  });

  it('tells a running day from a recorded one', () => {
    expect(dayCellVariant(day({ kind: 'TODAY', inProgress: true, workedMinutes: 95 }))).toBe('running');
    expect(dayCellVariant(day({ workedMinutes: 480 }))).toBe('worked');
  });

  it('shows approved and requested leave differently', () => {
    expect(dayCellVariant(day({ kind: 'LEAVE', leave: { type: 'ANNUAL', status: 'APPROVED' } }))).toBe(
      'leave',
    );
    expect(dayCellVariant(day({ kind: 'OPEN', leave: { type: 'SICK', status: 'PENDING' } }))).toBe(
      'leavePending',
    );
  });

  it('separates a holiday, a workday without entry and a day off', () => {
    expect(dayCellVariant(day({ dayType: 'HOLIDAY', kind: 'OFF', targetMinutes: 0 }))).toBe('holiday');
    expect(dayCellVariant(day({ kind: 'OPEN' }))).toBe('missingEntry');
    expect(dayCellVariant(day({ dayType: 'WEEKEND', kind: 'OFF', targetMinutes: 0 }))).toBe('off');
    expect(dayCellVariant(day({ kind: 'FUTURE' }))).toBe('empty');
  });
});

function review(overrides: Partial<WeekReview> = {}): WeekReview {
  return {
    employee: { id: 'e-2', displayName: 'Lena Schulz', employeeNumber: 'FG-2043' },
    team: { id: 't-4', name: 'Crew 4' },
    weekStart: '2026-10-05',
    weekEnd: '2026-10-11',
    status: 'NOT_REVIEWED',
    version: 3,
    weekComplete: true,
    days: [],
    history: [],
    workedMinutes: 2280,
    targetMinutes: 2400,
    creditedMinutes: 0,
    overtimeMinutes: 0,
    missingMinutes: 120,
    breakMinutes: 150,
    openIssueDays: 0,
    pendingCorrectionDays: 0,
    ...overrides,
  };
}

const arben = review({
  employee: { id: 'e-1', displayName: 'Arben Krasniqi', employeeNumber: 'FG-2041' },
  version: 9,
});

function renderDialog(ui: ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithProviders(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  backend.GET.mockReset();
  backend.POST.mockReset();
});

describe('approving weeks', () => {
  it('approves one week with its version and the note, then closes', async () => {
    backend.POST.mockResolvedValue(reply(review({ status: 'APPROVED', version: 4 })));
    const onOpenChange = vi.fn();
    const onApproved = vi.fn();
    const user = userEvent.setup();
    renderDialog(
      <ApproveDialog reviews={[review()]} isoWeek={41} onOpenChange={onOpenChange} onApproved={onApproved} />,
    );

    const dialog = await screen.findByRole('dialog', { name: 'Approve this week?' });
    expect(within(dialog).getByText('2:00')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/Note/), 'Checked with the crew lead');
    await user.click(within(dialog).getByRole('button', { name: 'Approve week' }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(backend.POST).toHaveBeenCalledWith(
      '/api/v1/employees/{employeeId}/week-reviews/{weekStart}/approve',
      {
        params: { path: { employeeId: 'e-2', weekStart: '2026-10-05' } },
        body: { version: 3, note: 'Checked with the crew lead' },
      },
    );
    expect(toasts.success).toHaveBeenCalledWith('Week approved for Lena Schulz');
    expect(onApproved).toHaveBeenCalledWith(['e-2']);
  });

  it('offers to reload when the week changed since it was loaded', async () => {
    backend.POST.mockResolvedValue(problem(409, 'CONFLICT'));
    const user = userEvent.setup();
    renderDialog(<ApproveDialog reviews={[review()]} onOpenChange={vi.fn()} />);

    await user.click(await screen.findByRole('button', { name: 'Approve week' }));
    expect(
      await screen.findByRole('dialog', { name: 'This record was changed elsewhere' }),
    ).toBeInTheDocument();
    expect(toasts.success).not.toHaveBeenCalled();
  });

  it('approves the weeks it can and names the ones it could not', async () => {
    backend.POST.mockImplementation(
      (_path: string, { params }: { params: { path: { employeeId: string } } }) =>
        Promise.resolve(
          params.path.employeeId === 'e-1' ? problem(409, 'CONFLICT') : reply(review({ status: 'APPROVED' })),
        ),
    );
    const onApproved = vi.fn();
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    renderDialog(
      <ApproveDialog reviews={[arben, review()]} onOpenChange={onOpenChange} onApproved={onApproved} />,
    );

    const dialog = await screen.findByRole('dialog', { name: 'Approve 2 weeks?' });
    expect(within(dialog).getByText('Arben Krasniqi, Lena Schulz')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Approve 2 weeks' }));

    expect(
      await within(dialog).findByText('Arben Krasniqi: it changed since the list was loaded'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('One week was not approved')).toBeInTheDocument();
    expect(toasts.success).toHaveBeenCalledWith('Week approved for Lena Schulz');
    expect(onApproved).toHaveBeenCalledWith(['e-2']);
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(within(dialog).queryByRole('button', { name: /Approve/ })).not.toBeInTheDocument();
  });
});

describe('requesting clarification', () => {
  it('needs a message before anything is sent', async () => {
    const user = userEvent.setup();
    renderDialog(<ClarifyDialog review={review()} onOpenChange={vi.fn()} />);

    await user.click(await screen.findByRole('button', { name: 'Send request' }));
    expect(await screen.findByText('Write the question for the employee.')).toBeInTheDocument();
    expect(backend.POST).not.toHaveBeenCalled();
  });

  it('starts from the chosen topic and sends the message with the week’s version', async () => {
    backend.POST.mockResolvedValue(reply(review({ status: 'CLARIFICATION_REQUESTED', version: 4 })));
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    renderDialog(<ClarifyDialog review={review()} onOpenChange={onOpenChange} />);

    const topic = await screen.findByRole('button', { name: 'Missing entry' });
    await user.click(topic);
    expect(topic).toHaveAttribute('aria-pressed', 'true');
    const message = screen.getByLabelText('Message to the employee');
    expect(message).toHaveValue(
      'A workday this week has no entry. Did you work that day? Please send a time correction.',
    );
    await user.type(message, ' Thanks!');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(backend.POST).toHaveBeenCalledWith(
      '/api/v1/employees/{employeeId}/week-reviews/{weekStart}/request-clarification',
      {
        params: { path: { employeeId: 'e-2', weekStart: '2026-10-05' } },
        body: {
          message:
            'A workday this week has no entry. Did you work that day? Please send a time correction. Thanks!',
          version: 3,
        },
      },
    );
    expect(toasts.success).toHaveBeenCalledWith('Clarification requested from Lena Schulz');
  });
});

describe('an employee’s week', () => {
  const reviewer: Access = {
    userId: 'u-1',
    employeeId: 'e-9',
    roles: ['SUPERVISOR'],
    canUseDashboard: true,
    permissions: [
      { code: 'timesheets.read', scope: 'TEAM' },
      { code: 'timesheets.approve', scope: 'TEAM' },
    ],
  };
  const dardan = review({
    employee: { id: 'e-3', displayName: 'Dardan Berisha', employeeNumber: 'FG-2042' },
  });

  it('steps to the previous and next employee of the same week, on the same day', async () => {
    backend.GET.mockImplementation(async (path: string) => {
      if (path === '/api/v1/employees/{employeeId}/week-reviews/{weekStart}') return reply(review());
      if (path === '/api/v1/week-reviews')
        return reply({ items: [arben, review(), dardan], page: 0, size: 100, totalItems: 3, totalPages: 1 });
      if (path === '/api/v1/employees/{employeeId}/timesheets/days/{date}')
        return reply({
          employeeId: 'e-2',
          date: '2026-10-07',
          timeZone: 'Europe/Berlin',
          dayType: 'WORKDAY',
          kind: 'RECORDED',
          sessions: [],
          corrections: [],
          statuses: [],
          workedMinutes: 0,
          breakMinutes: 0,
          creditedMinutes: 0,
          overtimeMinutes: 0,
          targetMinutes: 480,
        });
      return reply({ items: [], page: 0, size: 50, totalItems: 0, totalPages: 0 });
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderWithProviders(
      <QueryClientProvider client={queryClient}>
        <AccessProvider access={reviewer}>
          <TimeEntryPage employeeId="e-2" />
        </AccessProvider>
      </QueryClientProvider>,
    );

    const queue = await screen.findByRole('navigation', { name: 'Employees this week' });
    expect(queue).toHaveTextContent('2 of 3');
    expect(within(queue).getByRole('link', { name: /Previous/ })).toHaveAttribute(
      'href',
      '/working-hours/e-1?date=2026-10-07',
    );
    expect(within(queue).getByRole('link', { name: /Next/ })).toHaveAttribute(
      'href',
      '/working-hours/e-3?date=2026-10-07',
    );
    expect(backend.GET).toHaveBeenCalledWith(
      '/api/v1/week-reviews',
      expect.objectContaining({
        params: { query: expect.objectContaining({ weekStart: '2026-10-05', page: 0, size: 100 }) },
      }),
    );
  });
});
