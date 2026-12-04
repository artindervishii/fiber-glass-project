import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { formatDuration } from '@/features/reports/format';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import type { Correction, TimesheetDay } from './api';
import { CorrectionReview } from './CorrectionReview';
import { CorrectionsInbox } from './CorrectionsInbox';
import { comparisonRows, neighbours, timeline } from './correctionView';

const navigation = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: navigation.push, replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/time-corrections',
  useSearchParams: () => new URLSearchParams(),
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
  const body = { type: 'about:blank', title: code, status, code, reference: 'REF-1' };
  return { data: undefined, error: body, response: new Response(null, { status }) };
}

function page<T>(items: T[]) {
  return { items, page: 0, size: 20, totalItems: items.length, totalPages: 1 };
}

const wrongBreak: Correction = {
  id: 'c-1',
  date: '2026-11-30',
  employee: { id: 'e-3', displayName: 'Lena Schulz', employeeNumber: 'FG-2043' },
  original: { startAt: '2026-11-30T06:00:00Z', endAt: '2026-11-30T15:20:00Z', breakMinutes: 30 },
  requested: { startAt: '2026-11-30T06:00:00Z', endAt: '2026-11-30T15:20:00Z', breakMinutes: 45 },
  requestedWorkedMinutes: 515,
  reasonCode: 'FORGOT_BREAK',
  note: 'Second break at the depot was not recorded.',
  reviewerName: 'Markus Vogel',
  status: 'PENDING',
  submittedAt: '2026-12-01T15:11:00Z',
  type: 'WRONG_BREAK',
  version: 0,
};

const missingStart: Correction = {
  id: 'c-2',
  date: '2026-11-25',
  employee: { id: 'e-1', displayName: 'Arben Krasniqi', employeeNumber: 'FG-2041' },
  requested: { startAt: '2026-11-25T06:30:00Z', endAt: '2026-11-25T15:00:00Z', breakMinutes: 45 },
  reasonCode: 'BATTERY_EMPTY',
  status: 'PENDING',
  submittedAt: '2026-12-01T15:10:00Z',
  type: 'MISSING_START',
  version: 0,
};

const day: TimesheetDay = {
  date: '2026-11-30',
  employeeId: 'e-3',
  timeZone: 'Europe/Berlin',
  kind: 'RECORDED',
  dayType: 'WORKDAY',
  workedMinutes: 530,
  creditedMinutes: 530,
  breakMinutes: 30,
  overtimeMinutes: 50,
  targetMinutes: 480,
  corrections: [],
  statuses: ['CORRECTION_PENDING'],
  sessions: [
    {
      id: 's-1',
      startedAt: '2026-11-30T06:00:00Z',
      endedAt: '2026-11-30T15:20:00Z',
      breakMinutes: 30,
      breaks: [],
      flags: [],
      workedMinutes: 530,
      jobSite: { id: 'j-1', name: 'FTTH Leipzig-Gohlis · Lot 3' },
      stopLocation: {
        status: 'CAPTURED',
        address: 'Lindenthaler Str. 61',
        latitude: 51.36,
        longitude: 12.37,
      },
    },
  ],
};

function access(permissions: Access['permissions']): Access {
  return { userId: 'u-1', employeeId: 'e-9', roles: ['ADMIN'], canUseDashboard: true, permissions };
}

const reviewer = access([
  { code: 'corrections.read', scope: 'ALL' },
  { code: 'corrections.approve', scope: 'ALL' },
  { code: 'timesheets.read', scope: 'ALL' },
]);

function renderAs(user: Access, ui: ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <AccessProvider access={user}>{ui}</AccessProvider>
    </QueryClientProvider>,
  );
}

/** The backend as the review page sees it: one request, its day, the queue and the employee's other requests. */
function serveReview(correction: Correction) {
  backend.GET.mockImplementation(async (path: string) => {
    if (path === '/api/v1/time-corrections/{correctionId}') return reply(correction);
    if (path === '/api/v1/employees/{employeeId}/timesheets/days/{date}') return reply(day);
    return reply(page([correction]));
  });
}

beforeEach(() => {
  backend.GET.mockReset();
  backend.POST.mockReset();
  navigation.push.mockReset();
});

describe('correction view', () => {
  it('marks only the values the request changes', () => {
    expect(comparisonRows(wrongBreak)).toEqual([
      { field: 'start', recorded: '2026-11-30T06:00:00Z', requested: '2026-11-30T06:00:00Z', changed: false },
      { field: 'end', recorded: '2026-11-30T15:20:00Z', requested: '2026-11-30T15:20:00Z', changed: false },
      { field: 'break', recorded: 30, requested: 45, changed: true },
    ]);
    // Nothing was recorded, so every requested value is a change.
    expect(comparisonRows(missingStart).map((row) => [row.recorded, row.changed])).toEqual([
      [undefined, true],
      [undefined, true],
      [undefined, true],
    ]);
    // The same instant written differently is not a change.
    const sameEnd = { ...wrongBreak, requested: { endAt: '2026-11-30T16:20:00+01:00' } };
    expect(comparisonRows(sameEnd)[1]!.changed).toBe(false);
  });

  it('places both spans on an hour axis, the requested one keeping recorded values it leaves alone', () => {
    const bars = timeline({
      original: { startAt: '2026-11-30T06:00:00Z', endAt: '2026-11-30T14:00:00Z' },
      requested: { endAt: '2026-11-30T16:00:00Z' },
    })!;
    expect(bars.ticks[0]).toBe('2026-11-30T05:00:00.000Z');
    expect(bars.ticks.at(-1)).toBe('2026-11-30T17:00:00.000Z');
    expect(bars.recorded).toEqual({ left: (1 / 12) * 100, width: (8 / 12) * 100 });
    expect(bars.requested).toEqual({ left: (1 / 12) * 100, width: (10 / 12) * 100 });
    expect(timeline({ requested: { breakMinutes: 30 } })).toBeUndefined();
  });

  it('steps through the review queue', () => {
    const queue = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(neighbours(queue, 'b')).toEqual({ index: 1, previous: { id: 'a' }, next: { id: 'c' } });
    expect(neighbours(queue, 'c')).toEqual({ index: 2, previous: { id: 'b' }, next: undefined });
    expect(neighbours(queue, 'decided')).toEqual({ index: -1, previous: undefined, next: { id: 'a' } });
  });

  it('writes durations as hours and minutes', () => {
    expect(formatDuration(530)).toBe('8:50');
    expect(formatDuration(45)).toBe('0:45');
    expect(formatDuration(-120)).toBe('−2:00');
  });
});

describe('Time Corrections inbox', () => {
  it('explains that the role has no correction permission', () => {
    renderAs(access([{ code: 'employees.read', scope: 'TEAM' }]), <CorrectionsInbox />);
    expect(
      screen.getByRole('heading', { name: 'You do not have access to Time Corrections' }),
    ).toBeInTheDocument();
    expect(backend.GET).not.toHaveBeenCalled();
  });

  it('lists waiting requests oldest first with recorded and requested values, and opens one', async () => {
    backend.GET.mockImplementation(
      async (path: string, init: { params: { query: Record<string, unknown> } }) => {
        if (path === '/api/v1/teams') return reply(page([]));
        if (init.params.query.size === 1) return reply({ ...page([]), totalItems: 2 });
        return reply(page([missingStart, wrongBreak]));
      },
    );
    const user = userEvent.setup();
    renderAs(reviewer, <CorrectionsInbox />);

    const row = (await screen.findByText('Lena Schulz')).closest('tr')!;
    expect(within(row).getByText('07:00 – 16:20')).toBeInTheDocument();
    expect(within(row).getByText('Break 0:45')).toBeInTheDocument();
    expect(within(row).getByText('Break not recorded')).toBeInTheDocument();
    const first = screen.getByText('Arben Krasniqi').closest('tr')!;
    expect(within(first).getByText('No entry')).toBeInTheDocument();
    expect(screen.getByText(/2 requests wait for a decision/)).toBeInTheDocument();
    expect(backend.GET).toHaveBeenCalledWith(
      '/api/v1/time-corrections',
      expect.objectContaining({
        params: { query: expect.objectContaining({ status: 'PENDING', sort: ['submittedAt,asc'] }) },
      }),
    );

    await user.click(row);
    expect(navigation.push).toHaveBeenCalledWith('/time-corrections/c-1');
  });
});

describe('Correction review', () => {
  it('compares recorded and requested values and shows the day totals the backend calculates', async () => {
    serveReview(wrongBreak);
    renderAs(reviewer, <CorrectionReview id="c-1" />);

    const table = await screen.findByRole('table', { name: 'Requested change' });
    const breakRow = within(table).getByRole('row', { name: /Break/ });
    expect(within(breakRow).getByText('0:30')).toBeInTheDocument();
    expect(within(breakRow).getByText('0:45')).toBeInTheDocument();
    expect(within(breakRow).getByText('Changed')).toBeInTheDocument();
    expect(
      within(within(table).getByRole('row', { name: /Start/ })).getByText('No change'),
    ).toBeInTheDocument();

    expect(await screen.findByText('FTTH Leipzig-Gohlis · Lot 3', { exact: false })).toBeInTheDocument();
    expect(screen.getByLabelText('Day total 8:50 now, 8:35 if approved')).toBeInTheDocument();
    // Coordinates never appear, only the address and how it was captured.
    expect(screen.queryByText(/51\.36/)).not.toBeInTheDocument();
  });

  it('approves with an optional message and shows the decision', async () => {
    serveReview(wrongBreak);
    const approved: Correction = {
      ...wrongBreak,
      status: 'APPROVED',
      decidedAt: '2026-12-01T16:00:00Z',
      decidedByName: 'Test admin',
      response: 'Thanks, fixed.',
      version: 1,
    };
    backend.POST.mockImplementation(async () => {
      serveReview(approved);
      return reply(approved);
    });
    const user = userEvent.setup();
    renderAs(reviewer, <CorrectionReview id="c-1" />);

    await user.click(await screen.findByRole('button', { name: 'Approve correction' }));
    const dialog = await screen.findByRole('dialog', { name: 'Approve this correction?' });
    expect(within(dialog).getByText('8:35 h')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox'), 'Thanks, fixed.');
    await user.click(within(dialog).getByRole('button', { name: 'Approve correction' }));

    await waitFor(() =>
      expect(backend.POST).toHaveBeenCalledWith('/api/v1/time-corrections/{correctionId}/approve', {
        params: { path: { correctionId: 'c-1' } },
        body: { response: 'Thanks, fixed.' },
      }),
    );
    expect(await screen.findByText('Approved by Test admin')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve correction' })).not.toBeInTheDocument();
  });

  it('asks for a reason before rejecting', async () => {
    serveReview(wrongBreak);
    backend.POST.mockResolvedValue(reply({ ...wrongBreak, status: 'REJECTED', response: 'Not on site.' }));
    const user = userEvent.setup();
    renderAs(reviewer, <CorrectionReview id="c-1" />);

    await user.click(await screen.findByRole('button', { name: 'Reject' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reject this correction?' });
    await user.click(within(dialog).getByRole('button', { name: 'Reject request' }));
    expect(
      within(dialog).getByText('Say why, so the employee can send a better request.'),
    ).toBeInTheDocument();
    expect(backend.POST).not.toHaveBeenCalled();

    await user.type(within(dialog).getByRole('textbox'), 'Not on site.');
    await user.click(within(dialog).getByRole('button', { name: 'Reject request' }));
    await waitFor(() =>
      expect(backend.POST).toHaveBeenCalledWith('/api/v1/time-corrections/{correctionId}/reject', {
        params: { path: { correctionId: 'c-1' } },
        body: { response: 'Not on site.' },
      }),
    );
  });

  it('offers a reload when someone else decided the request first', async () => {
    serveReview(wrongBreak);
    backend.POST.mockResolvedValue(problem(409, 'CORRECTION_NOT_PENDING'));
    const user = userEvent.setup();
    renderAs(reviewer, <CorrectionReview id="c-1" />);

    await user.click(await screen.findByRole('button', { name: 'Approve correction' }));
    const dialog = await screen.findByRole('dialog', { name: 'Approve this correction?' });
    await user.click(within(dialog).getByRole('button', { name: 'Approve correction' }));

    const changed = await screen.findByRole('dialog', { name: 'This request was already decided' });
    await user.click(within(changed).getByRole('button', { name: 'Reload request' }));
    await waitFor(() =>
      expect(
        backend.GET.mock.calls.filter(([path]) => path === '/api/v1/time-corrections/{correctionId}'),
      ).toHaveLength(2),
    );
  });

  it('is read-only without the permission to approve, and hides the day without timesheet access', async () => {
    serveReview(wrongBreak);
    renderAs(access([{ code: 'corrections.read', scope: 'TEAM' }]), <CorrectionReview id="c-1" />);

    expect(
      await screen.findByText(/Deciding it needs the permission to approve corrections/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve correction' })).not.toBeInTheDocument();
    expect(screen.queryByText('The day as recorded')).not.toBeInTheDocument();
    expect(backend.GET).not.toHaveBeenCalledWith(
      '/api/v1/employees/{employeeId}/timesheets/days/{date}',
      expect.anything(),
    );
  });

  it('says when the request does not exist', async () => {
    backend.GET.mockImplementation(async (path: string) =>
      path === '/api/v1/time-corrections/{correctionId}' ? problem(404, 'NOT_FOUND') : reply(page([])),
    );
    renderAs(reviewer, <CorrectionReview id="missing" />);
    expect(await screen.findByText('This request does not exist')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Time Corrections' })).toHaveAttribute(
      'href',
      '/time-corrections',
    );
  });
});
