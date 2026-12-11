import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { notify } from '@/components/feedback/Toaster';
import { FORMAT_LOCALES, type Locale } from '@/i18n/config';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { messages, renderWithProviders } from '@/test/render';
import {
  type ApprovalWeek,
  type ApprovalWeeks,
  type ReportDefinition,
  type ReportExport,
  type ReportPreview,
  type ReportSchedule,
  useStartExport,
} from './api';
import { ReportCatalog } from './Catalog';
import { ConfigureReport } from './Configure';
import { ExportHistory } from './ExportHistory';
import { ReportPreviewPage } from './Preview';
import {
  approvalNotice,
  configureHref,
  exportBody,
  keyOf,
  periodDays,
  periodQuery,
  presetOf,
  presetRange,
  type ReportSettings,
  schedulePeriods,
  settingsFromQuery,
  settingsOf,
  settingsOfTemplate,
  settingsQuery,
  slugOf,
  templateBody,
  valuesOf,
  weekRuns,
} from './reportView';
import { ScheduleList } from './Schedules';

/** Multi-step form flows type and click a lot; under a full parallel run they need more than the 5 s default. */
const LONG_FLOW_MS = 15_000;

const navigation = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: navigation.push, replace: navigation.replace, refresh: vi.fn() }),
  usePathname: () => '/reports',
  useSearchParams: () => new URLSearchParams(),
}));

/** Backend calls through the typed client. */
const backend = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), PUT: vi.fn(), DELETE: vi.fn() }));
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  api: backend,
}));

function reply(data: unknown, status = 200) {
  return { data, error: undefined, response: new Response(null, { status }) };
}

function problem(status: number, code: string) {
  const body = { type: 'about:blank', title: code, status, code, reference: 'REF-7' };
  return { data: undefined, error: body, response: new Response(null, { status }) };
}

function page<T>(items: T[]) {
  return { items, page: 0, size: 20, totalItems: items.length, totalPages: 1 };
}

const TEAM = '0f6a5f0e-5d7e-4c1b-9a51-0c3a8f0b2d11';
const EMPLOYEE = '5b0d3c2a-7e41-4f6b-8c0e-2d9a1b7c4e55';

const monthly: ReportDefinition = {
  key: 'MONTHLY_TIMESHEETS',
  category: 'HOURS',
  formats: ['CSV', 'XLSX', 'PDF'],
  parameters: [
    { name: 'from', type: 'DATE', required: true },
    { name: 'to', type: 'DATE', required: true },
    { name: 'teamId', type: 'TEAM', required: false },
    { name: 'employeeId', type: 'EMPLOYEE', required: false },
    { name: 'search', type: 'TEXT', required: false },
    { name: 'active', type: 'BOOLEAN', required: false },
    {
      name: 'approval',
      type: 'ENUM',
      required: false,
      allowedValues: ['APPROVED_ONLY', 'APPROVED_AND_WAITING', 'ALL_RECORDED'],
      defaultValue: 'APPROVED_ONLY',
    },
  ],
  columns: [
    { key: 'employeeNumber', type: 'TEXT' },
    { key: 'employeeName', type: 'TEXT' },
    { key: 'date', type: 'DATE' },
    { key: 'dayType', type: 'TEXT' },
    { key: 'start', type: 'DATETIME' },
    { key: 'workedMinutes', type: 'MINUTES' },
    { key: 'overtimeMinutes', type: 'MINUTES' },
  ],
  maxPeriodDays: 92,
  previewRowLimit: 50,
};

const balances: ReportDefinition = {
  key: 'LEAVE_BALANCES',
  category: 'LEAVE',
  formats: ['CSV', 'XLSX', 'PDF'],
  parameters: [
    { name: 'year', type: 'YEAR', required: true },
    { name: 'teamId', type: 'TEAM', required: false },
  ],
  columns: [
    { key: 'employeeName', type: 'TEXT' },
    { key: 'remainingDays', type: 'DAYS' },
  ],
  previewRowLimit: 50,
};

const requests: ReportDefinition = {
  key: 'LEAVE_REQUESTS',
  category: 'LEAVE',
  formats: ['CSV', 'PDF'],
  parameters: [
    { name: 'from', type: 'DATE', required: false },
    { name: 'to', type: 'DATE', required: false },
    {
      name: 'leaveStatus',
      type: 'ENUM',
      required: false,
      allowedValues: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'],
    },
  ],
  columns: [
    { key: 'employeeName', type: 'TEXT' },
    { key: 'leaveType', type: 'TEXT' },
  ],
  previewRowLimit: 50,
};

function week(number: number, from: string, to: string, over: Partial<ApprovalWeek> = {}): ApprovalWeek {
  return {
    week: `2026-W${number}`,
    weekStart: from,
    from,
    to,
    ended: true,
    status: 'APPROVED',
    inclusion: 'INCLUDED',
    timesheets: 4,
    approved: 4,
    includedTimesheets: 4,
    notReviewed: 0,
    clarificationRequested: 0,
    reopened: 0,
    ...over,
  };
}

/** November 2026 as the backend reports it for "approved only": two weeks in, three left out. */
const novemberWeeks: ApprovalWeeks = {
  approval: 'APPROVED_ONLY',
  employees: 4,
  timesheets: 20,
  approvedTimesheets: 10,
  includedTimesheets: 10,
  weeks: [
    week(45, '2026-11-02', '2026-11-08'),
    week(46, '2026-11-09', '2026-11-15'),
    week(47, '2026-11-16', '2026-11-22', { status: 'NOT_APPROVED', inclusion: 'EXCLUDED', approved: 0 }),
    week(48, '2026-11-23', '2026-11-29', {
      status: 'PARTLY_APPROVED',
      inclusion: 'PARTLY_INCLUDED',
      approved: 2,
      includedTimesheets: 2,
    }),
    week(49, '2026-11-30', '2026-11-30', {
      ended: false,
      status: 'NOT_APPROVED',
      inclusion: 'EXCLUDED',
      approved: 0,
    }),
  ],
};

const novemberPreview: ReportPreview = {
  report: 'MONTHLY_TIMESHEETS',
  columns: [
    { key: 'employeeName', type: 'TEXT' },
    { key: 'date', type: 'DATE' },
    { key: 'dayType', type: 'TEXT' },
    { key: 'start', type: 'DATETIME' },
    { key: 'workedMinutes', type: 'MINUTES' },
    { key: 'overtimeMinutes', type: 'MINUTES' },
  ],
  rows: [
    ['Dardan Berisha', '2026-11-02', 'WORKDAY', '2026-11-02 07:05', 485, 5],
    ['Dardan Berisha', '2026-11-07', 'WEEKEND', null, 0, 0],
  ],
  truncated: true,
  totalRows: 120,
  summary: {
    rows: 120,
    employees: 4,
    teams: 2,
    totals: [
      { column: 'workedMinutes', value: 61_385 },
      { column: 'overtimeMinutes', value: 95 },
    ],
    counts: [
      { column: 'dayType', value: 'WORKDAY', rows: 84 },
      { column: 'dayType', value: 'WEEKEND', rows: 36 },
    ],
  },
  approvalWeeks: novemberWeeks,
};

function exportOf(over: Partial<ReportExport>): ReportExport {
  return {
    id: 'x-1',
    report: 'MONTHLY_TIMESHEETS',
    parameters: { from: '2026-11-01', to: '2026-11-30', approval: 'ALL_RECORDED' },
    format: 'XLSX',
    includeTotals: false,
    status: 'READY',
    fileName: 'fiberglass-aa_monthly-timesheets_2026-11.xlsx',
    rowCount: 390,
    sizeBytes: 32_437,
    createdAt: '2026-12-04T18:49:50Z',
    completedAt: '2026-12-04T18:49:51Z',
    expiresAt: '2027-01-03T18:49:51Z',
    ...over,
  };
}

const schedule: ReportSchedule = {
  id: 'sc-1',
  name: 'Payroll month',
  report: 'MONTHLY_TIMESHEETS',
  parameters: { approval: 'APPROVED_ONLY' },
  format: 'XLSX',
  includeTotals: false,
  frequency: 'MONTHLY',
  dayOfMonth: 1,
  timeOfDay: '06:00:00',
  timeZone: 'Europe/Berlin',
  period: 'PREVIOUS_MONTH',
  active: true,
  nextRunAt: '2027-01-01T05:00:00Z',
  createdAt: '2026-12-04T18:50:00Z',
  updatedAt: '2026-12-04T18:50:00Z',
  version: 0,
};

/** Reports are open to whoever the backend lets run them; the account only names the denied state. */
const payroll: Access = {
  userId: 'u-3',
  employeeId: 'e-3',
  roles: ['PAYROLL'],
  canUseDashboard: true,
  permissions: [{ code: 'reports.run', scope: 'ALL' }],
};

function renderPage(ui: ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <AccessProvider access={payroll}>{ui}</AccessProvider>
    </QueryClientProvider>,
  );
}

/** The backend's answers to the GETs every reports page makes. */
function serveReads(extra: Record<string, unknown> = {}) {
  backend.GET.mockImplementation(async (path: string) => {
    if (path in extra) return reply(extra[path]);
    if (path === '/api/v1/reports/definitions') return reply([monthly, balances, requests]);
    if (path === '/api/v1/reports/exports') return reply(page([]));
    if (path === '/api/v1/reports/schedules') return reply(page([]));
    if (path === '/api/v1/reports/templates') return reply(page([]));
    if (path === '/api/v1/teams') return reply(page([]));
    throw new Error(`Unexpected GET ${path}`);
  });
}

beforeEach(() => {
  backend.GET.mockReset();
  backend.POST.mockReset();
  backend.PUT.mockReset();
  backend.DELETE.mockReset();
  navigation.push.mockReset();
  navigation.replace.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('report settings', () => {
  const today = '2026-12-04';

  it('maps report keys to addresses and back', () => {
    expect(slugOf('MONTHLY_TIMESHEETS')).toBe('monthly-timesheets');
    expect(keyOf('payroll-preparation')).toBe('PAYROLL_PREPARATION');
    expect(keyOf('salaries')).toBeUndefined();
  });

  it('turns the period buttons into calendar days, across the turn of the year', () => {
    expect(presetRange('THIS_MONTH', today)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(presetRange('LAST_MONTH', '2026-01-15')).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(presetRange('LAST_MONTH', '2028-03-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(presetRange('THIS_QUARTER', '2026-11-15')).toEqual({ from: '2026-10-01', to: '2026-12-31' });
    expect(presetRange('CUSTOM', today)).toBeUndefined();
    expect(presetOf('2026-11-01', '2026-11-30', today)).toBe('LAST_MONTH');
    expect(presetOf('2026-11-03', '2026-11-30', today)).toBe('CUSTOM');
    expect(presetOf(undefined, undefined, today)).toBe('ANY');
  });

  it('starts payroll timesheets with last month and every column', () => {
    expect(settingsFromQuery(monthly, {}, today)).toEqual({
      report: 'MONTHLY_TIMESHEETS',
      parameters: { from: '2026-11-01', to: '2026-11-30', approval: 'APPROVED_ONLY' },
      format: 'XLSX',
      includeTotals: false,
    });
    expect(settingsFromQuery(balances, { year: '1850' }, today).parameters).toEqual({ year: 2026 });
    expect(settingsFromQuery(requests, {}, today)).toMatchObject({ parameters: {}, format: 'CSV' });
  });

  it('keeps only the values the report accepts from an address', () => {
    const settings = settingsFromQuery(
      monthly,
      {
        from: '2026-11-01',
        to: '30.11.2026',
        teamId: 'crew-4',
        employeeId: EMPLOYEE,
        projectId: TEAM,
        approval: 'EVERYTHING',
        columns: 'date,salary,date,workedMinutes',
        format: 'DOCX',
        totals: '1',
        template: 'not-a-uuid',
      },
      today,
    );
    expect(settings).toEqual({
      report: 'MONTHLY_TIMESHEETS',
      parameters: { from: '2026-11-01', to: '2026-11-30', employeeId: EMPLOYEE, approval: 'APPROVED_ONLY' },
      columns: ['date', 'workedMinutes'],
      format: 'XLSX',
      includeTotals: true,
    });
  });

  it('writes settings into an address that reads back the same', () => {
    const settings: ReportSettings = {
      report: 'MONTHLY_TIMESHEETS',
      parameters: {
        from: '2026-10-05',
        to: '2026-11-20',
        teamId: TEAM,
        search: 'Berisha',
        active: false,
        approval: 'APPROVED_AND_WAITING',
      },
      columns: ['employeeName', 'workedMinutes'],
      format: 'PDF',
      includeTotals: true,
    };
    const query = Object.fromEntries(new URLSearchParams(settingsQuery(settings)));
    expect(settingsFromQuery(monthly, query, today)).toEqual(settings);
    expect(configureHref(settings)).toMatch(/^\/reports\/monthly-timesheets\?from=2026-10-05&to=2026-11-20&/);
  });

  it('reads the form back into the settings it came from, dropping empty filters', () => {
    const settings = settingsFromQuery(monthly, { columns: 'date,workedMinutes', active: 'true' }, today);
    const values = valuesOf(settings, monthly, today);
    expect(values).toMatchObject({
      period: 'LAST_MONTH',
      active: 'ACTIVE',
      columns: ['date', 'workedMinutes'],
    });
    expect(settingsOf(values, monthly)).toEqual(settings);
    expect(
      settingsOf(
        { ...values, search: '  ', active: 'ALL', columns: monthly.columns.map((c) => c.key) },
        monthly,
      ).parameters,
    ).toEqual({ from: '2026-11-01', to: '2026-11-30', approval: 'APPROVED_ONLY' });
    const anyTime = valuesOf(settingsFromQuery(requests, {}, today), requests, today);
    expect(settingsOf({ ...anyTime, from: '2026-01-01', to: '2026-01-31' }, requests).parameters).toEqual({});
  });

  it('sends exports in the chosen format and saves templates without the period', () => {
    const settings = settingsFromQuery(monthly, { totals: '1', teamId: TEAM }, today);
    expect(exportBody(settings, 'CSV')).toEqual({
      report: 'MONTHLY_TIMESHEETS',
      parameters: { from: '2026-11-01', to: '2026-11-30', teamId: TEAM, approval: 'APPROVED_ONLY' },
      format: 'CSV',
      includeTotals: true,
    });
    expect(templateBody(settings, '  Payroll  ', 3)).toEqual({
      name: 'Payroll',
      report: 'MONTHLY_TIMESHEETS',
      parameters: { teamId: TEAM, approval: 'APPROVED_ONLY' },
      format: 'XLSX',
      includeTotals: true,
      version: 3,
    });
    const template = {
      id: EMPLOYEE,
      report: 'MONTHLY_TIMESHEETS' as const,
      parameters: {},
      includeTotals: false,
    };
    expect({
      ...settingsOfTemplate(template),
      ...periodQuery({ from: '2026-10-01', to: '2026-10-31', x: 'y' }),
    }).toEqual({ format: 'XLSX', template: EMPLOYEE, from: '2026-10-01', to: '2026-10-31' });
  });

  it('offers the schedule periods that fit the report', () => {
    expect(schedulePeriods(monthly)).toEqual({
      periods: ['PREVIOUS_DAY', 'PREVIOUS_WEEK', 'PREVIOUS_MONTH'],
      required: true,
    });
    expect(schedulePeriods(requests).required).toBe(false);
    expect(schedulePeriods(balances)).toEqual({ periods: ['CURRENT_YEAR', 'PREVIOUS_YEAR'], required: true });
  });

  it('sorts the backend weeks into approved, left out and running', () => {
    const notice = approvalNotice(novemberWeeks);
    expect(notice.approved.map((w) => w.week)).toEqual(['2026-W45', '2026-W46']);
    expect(notice.missing.map((w) => w.week)).toEqual(['2026-W47', '2026-W48', '2026-W49']);
    expect(notice.running.map((w) => w.week)).toEqual(['2026-W49']);
    expect(weekRuns(notice.missing)).toEqual([[47, 49]]);
    expect(weekRuns([notice.approved[0]!, notice.missing[1]!])).toEqual([
      [45, 45],
      [48, 48],
    ]);
    expect(periodDays('2026-11-01', '2026-11-30')).toBe(30);
    expect(periodDays('2026-03-28', '2026-03-30')).toBe(3);
  });
});

describe('report catalog', () => {
  it('lists the reports the account may run and opens one', async () => {
    serveReads({ '/api/v1/reports/exports': { ...page([]), totalItems: 2 } });
    const user = userEvent.setup();
    renderPage(<ReportCatalog />);

    const row = await screen.findByRole('row', { name: /Monthly timesheets/ });
    expect(within(row).getByText('Payroll, accounting')).toBeInTheDocument();
    expect(within(row).getByText('PDF')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Leave balances/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Export history/ })).toHaveTextContent('2');

    await user.click(within(row).getByText('Monthly timesheets'));
    expect(navigation.push).toHaveBeenCalledWith('/reports/monthly-timesheets');
  });

  it('says so when the role cannot run reports', async () => {
    backend.GET.mockImplementation(async (path: string) =>
      path === '/api/v1/reports/definitions' ? problem(403, 'FORBIDDEN') : reply(page([])),
    );
    renderPage(<ReportCatalog />);
    expect(await screen.findByText(/Your role cannot run reports/)).toBeInTheDocument();
  });
});

describe('configure a report', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T10:00:00Z'));
  });

  it(
    'shows the weeks the approval option leaves out and previews the settings',
    async () => {
      serveReads();
      backend.POST.mockImplementation(async (path: string) => {
        if (path === '/api/v1/reports/approval-weeks') return reply(novemberWeeks);
        throw new Error(`Unexpected POST ${path}`);
      });
      const user = userEvent.setup();
      renderPage(<ConfigureReport reportKey="MONTHLY_TIMESHEETS" query={{}} />);

      expect(await screen.findByText('Weeks 47 – 49 are not fully in this export')).toBeInTheDocument();
      expect(screen.getByText(/Week 47 · .*: not approved yet/)).toBeInTheDocument();
      expect(screen.getByText(/Week 48 · .*: 2 of 4 timesheets included/)).toBeInTheDocument();
      expect(screen.getByText(/Week 49 · .*: still running/)).toBeInTheDocument();
      expect(backend.POST).toHaveBeenCalledWith(
        '/api/v1/reports/approval-weeks',
        expect.objectContaining({
          body: {
            report: 'MONTHLY_TIMESHEETS',
            parameters: { from: '2026-11-01', to: '2026-11-30', approval: 'APPROVED_ONLY' },
          },
        }),
      );

      await user.click(screen.getByRole('radio', { name: /All recorded hours/ }));
      await user.click(screen.getByRole('button', { name: 'Clear' }));
      await user.click(screen.getByRole('button', { name: 'Preview report' }));
      expect(await screen.findByText('Choose at least one column.')).toBeInTheDocument();
      expect(navigation.push).not.toHaveBeenCalled();

      await user.click(screen.getByRole('checkbox', { name: 'Name' }));
      await user.click(screen.getByRole('checkbox', { name: 'Recorded' }));
      await user.click(screen.getByRole('button', { name: 'Preview report' }));
      await waitFor(() =>
        expect(navigation.push).toHaveBeenCalledWith(
          '/reports/monthly-timesheets/preview?from=2026-11-01&to=2026-11-30&approval=ALL_RECORDED&columns=employeeName%2CworkedMinutes&format=XLSX',
        ),
      );
    },
    LONG_FLOW_MS,
  );
});

describe('report preview', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T10:00:00Z'));
  });

  it('shows the totals, the first rows and the weeks left out', async () => {
    serveReads();
    backend.POST.mockImplementation(async (path: string) => {
      if (path === '/api/v1/reports/preview') return reply(novemberPreview);
      throw new Error(`Unexpected POST ${path}`);
    });
    renderPage(
      <ReportPreviewPage reportKey="MONTHLY_TIMESHEETS" query={{ from: '2026-11-01', to: '2026-11-30' }} />,
    );

    const table = await screen.findByRole('table');
    expect(screen.getByText('Preview · first 2 of 120 rows')).toBeInTheDocument();
    expect(screen.getByText('Day type: Workday 84 · Weekend 36')).toBeInTheDocument();
    expect(screen.getByText('Weeks 45 – 46 approved')).toBeInTheDocument();
    expect(screen.getByText('Weeks 47 – 49 are not fully in this export')).toBeInTheDocument();
    // Totals come from the backend: hours grouped, whole minutes.
    expect(screen.getAllByText('1,023:05').length).toBeGreaterThan(0);

    const [, workday, weekend] = within(table).getAllByRole('row');
    expect(within(workday!).getByText('Workday')).toBeInTheDocument();
    expect(within(workday!).getByText('8:05')).toBeInTheDocument();
    expect(within(weekend!).getByText('Weekend')).toBeInTheDocument();
    const totals = within(table).getAllByRole('row').at(-1)!;
    expect(within(totals).getByText('Total · 4 employees')).toBeInTheDocument();
    expect(within(totals).getByText('1:35')).toBeInTheDocument();
  });

  it('exports, follows the export until it is ready and downloads it through the dashboard', async () => {
    serveReads({ '/api/v1/reports/exports/{exportId}': exportOf({ status: 'READY' }) });
    backend.POST.mockImplementation(async (path: string) => {
      if (path === '/api/v1/reports/preview') return reply(novemberPreview);
      if (path === '/api/v1/reports/exports') return reply(exportOf({ status: 'QUEUED' }), 201);
      throw new Error(`Unexpected POST ${path}`);
    });
    const download = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(new Blob(['PK']), {
        status: 200,
        headers: {
          'content-disposition': 'attachment; filename="fiberglass-aa_monthly-timesheets_2026-11.xlsx"',
        },
      }),
    );
    URL.createObjectURL = vi.fn(() => 'blob:export');
    URL.revokeObjectURL = vi.fn();
    const user = userEvent.setup();
    renderPage(
      <ReportPreviewPage
        reportKey="MONTHLY_TIMESHEETS"
        query={{ from: '2026-11-01', to: '2026-11-30', approval: 'ALL_RECORDED', totals: '1' }}
      />,
    );

    await user.click(await screen.findByRole('button', { name: 'Export as Excel' }));
    expect(backend.POST).toHaveBeenCalledWith(
      '/api/v1/reports/exports',
      expect.objectContaining({
        body: {
          report: 'MONTHLY_TIMESHEETS',
          parameters: { from: '2026-11-01', to: '2026-11-30', approval: 'ALL_RECORDED' },
          format: 'XLSX',
          includeTotals: true,
          language: 'en',
        },
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Your export is ready' });
    expect(within(dialog).getByText('fiberglass-aa_monthly-timesheets_2026-11.xlsx')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Download' }));
    await waitFor(() =>
      expect(download).toHaveBeenCalledWith(
        '/api/backend/api/v1/reports/exports/x-1/file',
        expect.objectContaining({ credentials: 'same-origin' }),
      ),
    );
  });
});

describe('export history', () => {
  it('downloads ready files, tries a failed export again and deletes one', async () => {
    const failed = exportOf({
      id: 'x-2',
      status: 'FAILED',
      fileName: undefined,
      failureCode: 'INTERNAL_ERROR',
      columns: ['employeeName', 'workedMinutes'],
      includeTotals: true,
    });
    serveReads({
      '/api/v1/reports/exports': page([exportOf({}), failed]),
      '/api/v1/reports/exports/{exportId}': exportOf({ id: 'x-3' }),
    });
    backend.POST.mockResolvedValue(reply(exportOf({ id: 'x-3', status: 'QUEUED' }), 201));
    backend.DELETE.mockResolvedValue(reply(undefined, 204));
    const deleted = vi.spyOn(notify, 'success');
    const user = userEvent.setup();
    renderPage(<ExportHistory />);

    const ready = await screen.findByRole('row', { name: /fiberglass-aa_monthly-timesheets_2026-11\.xlsx/ });
    expect(within(ready).getByRole('button', { name: 'Download' })).toBeInTheDocument();
    expect(within(ready).getByText('Ready')).toBeInTheDocument();

    const broken = screen.getByRole('row', { name: /Failed/ });
    expect(within(broken).getByText(/Something went wrong on our side/)).toBeInTheDocument();
    await user.click(within(broken).getByRole('button', { name: 'Try again' }));
    expect(backend.POST).toHaveBeenCalledWith(
      '/api/v1/reports/exports',
      expect.objectContaining({
        body: {
          report: 'MONTHLY_TIMESHEETS',
          parameters: failed.parameters,
          columns: ['employeeName', 'workedMinutes'],
          format: 'XLSX',
          includeTotals: true,
          language: 'en',
        },
      }),
    );
    await user.keyboard('{Escape}');

    await user.click(within(ready).getByRole('button', { name: /actions/i }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete export' }));
    const confirm = await screen.findByRole('dialog', { name: 'Delete this export?' });
    await user.click(within(confirm).getByRole('button', { name: 'Delete export' }));
    await waitFor(() =>
      expect(backend.DELETE).toHaveBeenCalledWith(
        '/api/v1/reports/exports/{exportId}',
        expect.objectContaining({ params: { path: { exportId: 'x-1' } } }),
      ),
    );
    expect(deleted).toHaveBeenCalledWith('Export deleted');
  });
});

describe('scheduled exports', () => {
  it('pauses a schedule with the version read and says so', async () => {
    serveReads({ '/api/v1/reports/schedules': page([schedule]) });
    backend.PUT.mockResolvedValue(reply({ ...schedule, active: false, version: 1 }));
    const paused = vi.spyOn(notify, 'success');
    const user = userEvent.setup();
    renderPage(<ScheduleList />);

    const row = await screen.findByRole('row', { name: /Payroll month/ });
    expect(within(row).getByText('Monthly on day 1 at 06:00')).toBeInTheDocument();
    expect(within(row).getByText('The month before')).toBeInTheDocument();

    await user.click(within(row).getByRole('switch', { name: 'Payroll month active' }));
    expect(backend.PUT).toHaveBeenCalledWith(
      '/api/v1/reports/schedules/{scheduleId}',
      expect.objectContaining({
        params: { path: { scheduleId: 'sc-1' } },
        body: expect.objectContaining({ active: false, version: 0, period: 'PREVIOUS_MONTH' }),
      }),
    );
    await waitFor(() => expect(paused).toHaveBeenCalledWith('“Payroll month” paused'));
  });
});

describe('export language', () => {
  /** The hook under the formatting locale next-intl gets for an app language (en → en-GB). */
  function startExportIn(language: Locale) {
    const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider
          locale={FORMAT_LOCALES[language]}
          messages={messages}
          timeZone="Europe/Berlin"
        >
          {children}
        </NextIntlClientProvider>
      </QueryClientProvider>
    );
    return renderHook(() => useStartExport(), { wrapper }).result;
  }

  it.each(['sq', 'de', 'en'] as const)(
    'asks for the file in the dashboard language (%s)',
    async (language) => {
      backend.POST.mockResolvedValue(reply(exportOf({ status: 'QUEUED' }), 201));
      const result = startExportIn(language);

      await act(() =>
        result.current.mutateAsync({
          report: 'TIMESHEET_SUMMARY',
          format: 'XLSX',
          parameters: { year: 2026 },
        }),
      );
      expect(backend.POST).toHaveBeenCalledWith('/api/v1/reports/exports', {
        body: { report: 'TIMESHEET_SUMMARY', format: 'XLSX', parameters: { year: 2026 }, language },
      });
    },
  );
});
