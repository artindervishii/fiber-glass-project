import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import type { DashboardOverview } from '../teams/api';
import type { WeekReviewOverview } from '../working-hours/api';
import { attentionItems } from './attention';
import { DashboardHome } from './DashboardHome';

/** Backend calls through the typed client, answered per path below. */
const backend = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }));
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  api: backend,
}));

function reply(data: unknown, status = 200) {
  return { data, error: undefined, response: new Response(null, { status }) };
}

function problem(status: number, code: string) {
  return {
    data: undefined,
    error: { type: 'about:blank', title: code, status, code, reference: 'ref-3', fieldErrors: [] },
    response: new Response(null, { status }),
  };
}

function weekOverview(overrides: Partial<WeekReviewOverview> = {}): WeekReviewOverview {
  return {
    employees: 9,
    notReviewed: 9,
    approved: 0,
    clarificationRequested: 0,
    reopened: 0,
    readyToApprove: 0,
    weekComplete: false,
    workedMinutes: 672,
    targetMinutes: 21600,
    creditedMinutes: 0,
    overtimeMinutes: 0,
    missingMinutes: 16662,
    weekStart: '2026-11-30',
    weekEnd: '2026-12-06',
    workedDays: 2,
    breakMinutes: 45,
    employeesWithOvertime: 0,
    incompleteDays: 35,
    employeesWithPendingCorrections: 0,
    ...overrides,
  };
}

const overview: DashboardOverview = {
  generatedAt: '2026-12-04T09:41:00Z',
  attendance: { workingNow: 5, onBreak: 1, notStartedToday: 2 },
  leave: { onLeaveToday: 1, onLeaveNext7Days: 3 },
  attendanceReviews: 2,
  missingClockOuts: 1,
  pendingCorrections: 0,
  pendingLeaveRequests: 4,
  overtimeMinutesThisWeek: 0,
};

describe('what needs attention', () => {
  it('lists open items most urgent first and leaves out what is done', () => {
    const items = attentionItems(overview, undefined);
    expect(items.map((item) => [item.key, item.count])).toEqual([
      ['missingClockOuts', 1],
      ['attendanceReviews', 2],
      ['pendingLeave', 4],
    ]);
  });

  it('lists nothing for parts the account may not see', () => {
    expect(attentionItems({}, undefined)).toEqual([]);
  });

  it('links last week’s ready weeks to that week’s review', () => {
    const [item] = attentionItems(undefined, {
      weekStart: '2026-11-23',
      overview: weekOverview({ readyToApprove: 7, weekComplete: true }),
    });
    expect(item).toMatchObject({ key: 'readyToApprove', count: 7, href: '/working-hours?week=2026-11-23' });
  });
});

const admin: Access = {
  userId: 'u-1',
  employeeId: 'e-9004',
  roles: ['ADMIN'],
  canUseDashboard: true,
  permissions: [
    { code: 'attendance.read', scope: 'ALL' },
    { code: 'timesheets.read', scope: 'ALL' },
    { code: 'leave.approve', scope: 'ALL' },
  ],
};

const projectManager: Access = {
  userId: 'u-2',
  employeeId: 'e-7',
  roles: ['PROJECT_MANAGER'],
  canUseDashboard: true,
  permissions: [{ code: 'projects.manage', scope: 'ALL' }],
};

function renderHome(access: Access) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <AccessProvider access={access}>
        <DashboardHome />
      </AccessProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-04T10:00:00Z'));
  backend.GET.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the start page', () => {
  it('shows the open items, who is working and this week’s hours from the backend', async () => {
    backend.GET.mockImplementation(
      (path: string, options: { params?: { query?: { weekStart?: string } } } = {}) => {
        if (path === '/api/v1/dashboard/overview') return Promise.resolve(reply(overview));
        if (path === '/api/v1/week-reviews/overview') {
          const lastWeek = options.params?.query?.weekStart === '2026-11-23';
          return Promise.resolve(
            reply(
              lastWeek
                ? weekOverview({ readyToApprove: 7, clarificationRequested: 1, weekComplete: true })
                : weekOverview(),
            ),
          );
        }
        return Promise.resolve(problem(404, 'NOT_FOUND'));
      },
    );
    renderHome(admin);

    const attention = await screen.findByRole('region', { name: 'Needs attention' });
    const rows = await within(attention).findAllByRole('link');
    expect(rows.map((row) => row.getAttribute('href'))).toEqual([
      '/attendance?show=missing',
      '/attendance',
      '/leave',
      '/working-hours?week=2026-11-23',
    ]);
    expect(rows[3]).toHaveTextContent('7 weeks ready to approve');
    expect(rows[3]).toHaveTextContent(
      'Week 48 · 23 Nov – 29 Nov 2026 · 0 of 9 approved · 1 waiting for an answer',
    );

    const now = screen.getByRole('region', { name: 'Right now' });
    expect(within(now).getByText('Updated 10:41')).toBeInTheDocument();
    expect(within(now).getByText('3 in the next 7 days')).toBeInTheDocument();

    const week = await screen.findByRole('region', { name: 'This week · Week 49' });
    expect(await within(week).findByText('11:12')).toBeInTheDocument();
    expect(within(week).getByText('35 incomplete days')).toBeInTheDocument();
    // Without policies in the access answer the overtime caption stays neutral.
    expect(within(week).getByText(/under the company's overtime rule$/)).toBeInTheDocument();
  });

  it('names the company’s overtime rule when the access answer carries it', async () => {
    backend.GET.mockImplementation((path: string) =>
      Promise.resolve(path === '/api/v1/dashboard/overview' ? reply(overview) : reply(weekOverview())),
    );
    renderHome({ ...admin, policies: { overtimeRule: 'AFTER_WEEKLY_TARGET' } });
    const week = await screen.findByRole('region', { name: 'This week · Week 49' });
    expect(await within(week).findByText(/time past the weekly target$/)).toBeInTheDocument();
    expect(within(week).queryByText(/overtime rule/)).not.toBeInTheDocument();
  });

  it('says so when nothing is open', async () => {
    backend.GET.mockImplementation((path: string) =>
      Promise.resolve(
        path === '/api/v1/dashboard/overview'
          ? reply({ generatedAt: overview.generatedAt, attendance: overview.attendance })
          : reply(weekOverview()),
      ),
    );
    renderHome(admin);
    expect(await screen.findByText('Nothing needs your attention right now.')).toBeInTheDocument();
  });

  it('shows the reference when the open items cannot be loaded', async () => {
    backend.GET.mockImplementation((path: string) =>
      Promise.resolve(
        path === '/api/v1/dashboard/overview' ? problem(500, 'INTERNAL_ERROR') : reply(weekOverview()),
      ),
    );
    renderHome(admin);
    expect(await screen.findByText('Open items could not be loaded')).toBeInTheDocument();
    expect(screen.getByText(/ref-3/)).toBeInTheDocument();
  });

  it('shows the site reports card only to accounts that may read site reports', async () => {
    const siteReports = { missingYesterday: 1, submittedToday: 3 };
    backend.GET.mockImplementation((path: string) =>
      Promise.resolve(
        path === '/api/v1/dashboard/overview' ? reply({ ...overview, siteReports }) : reply(weekOverview()),
      ),
    );
    const reader: Access = {
      ...admin,
      permissions: [...admin.permissions, { code: 'sitereports.read', scope: 'ALL' }],
    };
    const { unmount } = renderHome(reader);
    const card = await screen.findByRole('region', { name: 'Site reports' });
    expect(
      within(card).getByRole('link', { name: /1 site report missing for yesterday/ }),
    ).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: /3 site reports submitted today/ })).toBeInTheDocument();
    unmount();

    renderHome(admin);
    await screen.findByRole('region', { name: 'Needs attention' });
    expect(screen.queryByRole('region', { name: 'Site reports' })).not.toBeInTheDocument();
  });

  it('leaves the site reports card out when the backend sends no site report figures', async () => {
    backend.GET.mockImplementation((path: string) =>
      Promise.resolve(path === '/api/v1/dashboard/overview' ? reply(overview) : reply(weekOverview())),
    );
    renderHome({ ...admin, permissions: [...admin.permissions, { code: 'sitereports.read', scope: 'ALL' }] });
    await screen.findByRole('region', { name: 'Needs attention' });
    expect(screen.queryByRole('region', { name: 'Site reports' })).not.toBeInTheDocument();
  });

  it('shows a calm note to an account without any of the dashboard’s figures', async () => {
    backend.GET.mockResolvedValue(problem(403, 'FORBIDDEN'));
    renderHome(projectManager);
    expect(await screen.findByText('Nothing to show here')).toBeInTheDocument();
    expect(backend.GET).not.toHaveBeenCalledWith('/api/v1/week-reviews/overview', expect.anything());
  });
});
