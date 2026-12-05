import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { notify } from '@/components/feedback/Toaster';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import type { SiteReportCoverageResponse, SiteReportResponse, SiteReportSummaryResponse } from './api';
import { type DashboardSiteReports, SiteReportsHomeCard } from './HomeCard';
import { SiteReportPage } from './SiteReportPage';
import { SiteReportsPage } from './SiteReportsPage';
import { coveragePeriod, coverageState, mondayOf, weekParam } from './view';

const navigation = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), search: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: navigation.push, replace: navigation.replace, refresh: vi.fn() }),
  usePathname: () => '/site-reports',
  useSearchParams: () => new URLSearchParams(navigation.search),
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
  const body = { type: 'about:blank', title: code, status, code, reference: 'REF-9' };
  return { data: undefined, error: body, response: new Response(null, { status }) };
}

function page<T>(items: T[]) {
  return { items, page: 0, size: 20, totalItems: items.length, totalPages: 1 };
}

const markus = { id: 'e-1001', employeeNumber: 'FG-1001', displayName: 'Markus Vogel' };
const arben = { id: 'e-2041', employeeNumber: 'FG-2041', displayName: 'Arben Krasniqi' };
const lena = { id: 'e-2042', employeeNumber: 'FG-2042', displayName: 'Lena Hoffmann' };
const lot3 = { id: 's-3', name: 'Lot 3', address: 'Georg-Schumann-Straße 118' };
const lot1 = { id: 's-1', name: 'Lot 1' };
const gohlis = { id: 'p-1', name: 'FTTH Leipzig-Gohlis' };

const submittedRow: SiteReportSummaryResponse = {
  id: 'r-1',
  jobSite: lot3,
  project: gohlis,
  date: '2026-12-03',
  status: 'SUBMITTED',
  author: markus,
  submittedAt: '2026-12-03T15:40:00Z',
  crewCount: 4,
  crewWorkedMinutes: 1890,
  photoCount: 3,
  hasObstructions: true,
  hasIncidents: false,
  weather: { condition: 'RAIN', temperatureC: 6 },
};

const draftRow: SiteReportSummaryResponse = {
  ...submittedRow,
  id: 'r-2',
  jobSite: lot1,
  date: '2026-12-04',
  status: 'DRAFT',
  submittedAt: undefined,
  crewCount: 0,
  crewWorkedMinutes: 0,
  photoCount: 0,
  hasObstructions: false,
  hasIncidents: true,
};

const report: SiteReportResponse = {
  id: 'r-1',
  jobSite: lot3,
  project: gohlis,
  date: '2026-12-03',
  status: 'SUBMITTED',
  author: markus,
  submittedBy: markus,
  submittedAt: '2026-12-03T15:40:00Z',
  weather: { condition: 'RAIN', temperatureC: 6 },
  workPerformed: 'Trench along Georg-Schumann-Straße.\nBlew fibre into 12 house connections.',
  quantities: [
    { activity: 'Trench', quantity: 85.5, unit: 'METER' },
    { activity: 'House connections', quantity: 1, unit: 'PIECE' },
  ],
  obstructions: 'Gas line not on the plan at no. 120; work stopped for 2 hours.',
  crew: [
    {
      employee: arben,
      firstStartAt: '2026-12-03T06:02:00Z',
      lastEndAt: '2026-12-03T15:31:00Z',
      workedMinutes: 525,
      working: false,
    },
    { employee: lena, firstStartAt: '2026-12-03T06:15:00Z', workedMinutes: 480, working: true },
  ],
  crewWorkedMinutes: 1005,
  photos: [
    {
      id: 'ph-1',
      caption: 'Gas line at no. 120',
      contentType: 'image/jpeg',
      sizeBytes: 812_000,
      uploadedAt: '2026-12-03T10:12:00Z',
      uploadedBy: markus,
    },
    {
      id: 'ph-2',
      contentType: 'image/jpeg',
      sizeBytes: 640_000,
      uploadedAt: '2026-12-03T14:05:00Z',
      uploadedBy: arben,
    },
  ],
  updatedAt: '2026-12-03T15:40:00Z',
  version: 7,
};

function access(permissions: Access['permissions']): Access {
  return { userId: 'u-1', employeeId: 'e-9', roles: ['ADMIN'], canUseDashboard: true, permissions };
}

const admin = access([
  { code: 'sitereports.read' },
  { code: 'sitereports.manage' },
  { code: 'employees.read', scope: 'ALL' },
]);
const supervisor = access([
  { code: 'sitereports.read' },
  { code: 'sitereports.write' },
  { code: 'employees.read', scope: 'TEAM' },
]);
const employee = access([{ code: 'employees.read', scope: 'SELF' }]);

function renderAs(user: Access, ui: ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <AccessProvider access={user}>{ui}</AccessProvider>
    </QueryClientProvider>,
  );
}

/** The lookups the filters read, plus whatever a test serves (a function answers with the current state). */
function serve(reads: Record<string, unknown>) {
  backend.GET.mockImplementation(async (path: string) => {
    if (path in reads) {
      const read = reads[path];
      return typeof read === 'function' ? (read as () => unknown)() : read;
    }
    if (path === '/api/v1/projects') return reply(page([{ ...gohlis, code: 'FG-P-2026-014' }]));
    if (path === '/api/v1/job-sites') return reply(page([{ ...lot3, project: gohlis }]));
    throw new Error(`Unexpected GET ${path}`);
  });
}

function queryOf(path: string) {
  const call = backend.GET.mock.calls.find(([called]) => called === path);
  return (call?.[1] as { params: { query: Record<string, unknown> } } | undefined)?.params.query;
}

beforeEach(() => {
  backend.GET.mockReset();
  backend.POST.mockReset();
  navigation.push.mockReset();
  navigation.replace.mockReset();
  navigation.search = '';
});

describe('coverage view helpers', () => {
  const today = '2026-12-05';
  it('tells submitted, draft, missing, due and empty days apart', () => {
    const day = { date: '2026-12-03', crewCount: 4 };
    expect(coverageState({ ...day, reportId: 'r', status: 'SUBMITTED' }, today)).toBe('SUBMITTED');
    expect(coverageState({ ...day, reportId: 'r', status: 'DRAFT' }, today)).toBe('DRAFT');
    expect(coverageState({ ...day, crewCount: 0, reportId: 'r', status: 'DRAFT' }, today)).toBe('DRAFT');
    expect(coverageState(day, today)).toBe('MISSING');
    expect(coverageState({ ...day, date: today }, today)).toBe('DUE');
    expect(coverageState({ ...day, crewCount: 0 }, today)).toBe('EMPTY');
    expect(coverageState(undefined, today)).toBe('EMPTY');
  });

  it('starts weeks on Monday and reads the week from the address', () => {
    expect(mondayOf('2026-12-05')).toBe('2026-11-30');
    expect(mondayOf('2026-11-30')).toBe('2026-11-30');
    expect(mondayOf('2027-01-03')).toBe('2026-12-28');
    expect(coveragePeriod('2026-12-02', 7)).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(coveragePeriod('2026-12-02', 14)).toEqual({ from: '2026-11-30', to: '2026-12-13' });
    expect(weekParam('2026-12-09', today)).toBe('2026-12-07');
    expect(weekParam('next week', today)).toBe('2026-11-30');
    expect(weekParam(undefined, today)).toBe('2026-11-30');
  });
});

describe('site reports list', () => {
  it('stays closed without sitereports.read and asks the backend nothing', () => {
    renderAs(employee, <SiteReportsPage />);
    expect(screen.getByRole('heading', { name: /you do not have access/i })).toBeInTheDocument();
    expect(backend.GET).not.toHaveBeenCalled();
  });

  it('lists reports with status, crew hours, photos and what was reported, and opens one', async () => {
    serve({ '/api/v1/site-reports': reply(page([submittedRow, draftRow])) });
    const user = userEvent.setup();
    renderAs(supervisor, <SiteReportsPage />);

    await screen.findByText('Lot 3');
    const table = screen.getByRole('table', { name: 'Site Reports' });
    const [, first, second] = within(table).getAllByRole('row');
    expect(within(first!).getByText('Lot 3')).toBeInTheDocument();
    expect(within(first!).getByText('FTTH Leipzig-Gohlis')).toBeInTheDocument();
    expect(within(first!).getByText('Submitted')).toBeInTheDocument();
    expect(within(first!).getByText('31:30')).toBeInTheDocument();
    expect(within(first!).getByText('Obstruction')).toBeInTheDocument();
    expect(within(first!).queryByText('Incident')).not.toBeInTheDocument();
    expect(within(second!).getByText('Draft')).toBeInTheDocument();
    expect(within(second!).getByText('Incident')).toBeInTheDocument();
    expect(queryOf('/api/v1/site-reports')).toMatchObject({ page: 0, size: 20, sort: ['date,desc'] });

    await user.click(within(first!).getByText('Lot 3'));
    expect(navigation.push).toHaveBeenCalledWith('/site-reports/r-1');
  });

  it('sends the filters kept in the address and offers to clear them when nothing matches', async () => {
    navigation.search = 'project=p-1&site=s-3&status=DRAFT&from=2026-11-01&to=2026-11-30&incidents=1&q=gas';
    serve({ '/api/v1/site-reports': reply(page([])) });
    const user = userEvent.setup();
    renderAs(supervisor, <SiteReportsPage />);

    expect(await screen.findByText('No site reports match these filters.')).toBeInTheDocument();
    expect(queryOf('/api/v1/site-reports')).toMatchObject({
      projectId: 'p-1',
      jobSiteId: 's-3',
      status: 'DRAFT',
      from: '2026-11-01',
      to: '2026-11-30',
      hasIncidents: true,
      hasObstructions: undefined,
      q: 'gas',
    });
    expect(screen.getByRole('list', { name: 'Active filters' })).toHaveTextContent('With incidents');

    await user.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    expect(navigation.replace).toHaveBeenLastCalledWith('/site-reports', { scroll: false });
  });

  it('switches to the coverage view and keeps the project filter', async () => {
    navigation.search = 'project=p-1&status=DRAFT&page=2';
    serve({ '/api/v1/site-reports': reply(page([submittedRow])) });
    const user = userEvent.setup();
    renderAs(supervisor, <SiteReportsPage />);

    await user.click(await screen.findByRole('radio', { name: 'Coverage' }));
    expect(navigation.replace).toHaveBeenCalledWith('/site-reports?project=p-1&view=coverage', {
      scroll: false,
    });
  });
});

describe('coverage', () => {
  const coverage: SiteReportCoverageResponse = {
    from: '2026-03-02',
    to: '2026-03-08',
    items: [
      {
        jobSite: lot3,
        project: gohlis,
        days: [
          { date: '2026-03-02', crewCount: 4, reportId: 'r-1', status: 'SUBMITTED' },
          { date: '2026-03-03', crewCount: 3, reportId: 'r-2', status: 'DRAFT' },
          { date: '2026-03-04', crewCount: 5 },
          { date: '2026-03-05', crewCount: 0 },
        ],
      },
    ],
  };

  it('shows each day of a job site as submitted, draft, missing or empty, with the crew count', async () => {
    navigation.search = 'view=coverage&week=2026-03-04';
    serve({ '/api/v1/site-reports/coverage': reply(coverage) });
    renderAs(supervisor, <SiteReportsPage />);

    const grid = await screen.findByRole('table', { name: /Site report coverage/ });
    expect(queryOf('/api/v1/site-reports/coverage')).toEqual({
      from: '2026-03-02',
      to: '2026-03-08',
      projectId: undefined,
    });
    expect(within(grid).getAllByRole('columnheader')).toHaveLength(8);
    const row = within(grid).getByRole('row', { name: /Lot 3/ });
    const submitted = within(row).getByRole('link', {
      name: /Mon, 2 Mar 2026: Report submitted, 4 people worked/,
    });
    expect(submitted).toHaveAttribute('href', '/site-reports/r-1');
    expect(within(row).getByRole('link', { name: /Report is a draft, 3 people worked/ })).toHaveAttribute(
      'href',
      '/site-reports/r-2',
    );
    expect(within(row).getByText(/Wed, 4 Mar 2026: Report missing, 5 people worked/)).toBeInTheDocument();
    expect(within(row).getAllByText('No crew and no report')).toHaveLength(4);
    expect(screen.getByText('Missing: crew worked, no report')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: '2 weeks' })).not.toBeInTheDocument();
  });

  it('moves by week through the address', async () => {
    navigation.search = 'view=coverage&week=2026-03-02';
    serve({ '/api/v1/site-reports/coverage': reply(coverage) });
    const user = userEvent.setup();
    renderAs(supervisor, <SiteReportsPage />);

    await user.click(await screen.findByRole('button', { name: 'Next week' }));
    expect(navigation.replace).toHaveBeenLastCalledWith('/site-reports?view=coverage&week=2026-03-09', {
      scroll: false,
    });
    await user.click(screen.getByRole('button', { name: 'This week' }));
    expect(navigation.replace).toHaveBeenLastCalledWith('/site-reports?view=coverage', { scroll: false });
  });

  it('says so when no job site had crew or a report', async () => {
    navigation.search = 'view=coverage';
    serve({ '/api/v1/site-reports/coverage': reply({ from: '2026-11-30', to: '2026-12-06', items: [] }) });
    renderAs(supervisor, <SiteReportsPage />);
    expect(await screen.findByText('No crew and no reports in this period')).toBeInTheDocument();
  });
});

describe('site report', () => {
  it('reads in order: weather, work, quantities, obstructions, notes, crew, photos', async () => {
    serve({ '/api/v1/site-reports/{reportId}': reply(report) });
    renderAs(supervisor, <SiteReportPage id="r-1" />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Lot 3' })).toBeInTheDocument();
    expect(
      screen.getByText(/FTTH Leipzig-Gohlis · Thu, 3 Dec 2026 · Written by Markus Vogel/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Submitted by Markus Vogel/)).toBeInTheDocument();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual([
      'Weather',
      'Work performed',
      'Quantities',
      'Obstructions',
      'Notes',
      'Crew',
      'Photos',
    ]);
    expect(screen.getByText('Rain')).toBeInTheDocument();
    expect(screen.getByText(/Blew fibre into 12 house connections/)).toBeInTheDocument();
    expect(screen.getByText('No notes.')).toBeInTheDocument();

    const quantities = screen.getByRole('table', { name: 'Quantities' });
    expect(within(quantities).getByRole('row', { name: 'Trench 85.5 metres' })).toBeInTheDocument();
    expect(within(quantities).getByRole('row', { name: 'House connections 1 piece' })).toBeInTheDocument();

    const crew = screen.getByRole('table', { name: 'Crew' });
    const arbenRow = within(crew).getByRole('row', { name: /Arben Krasniqi/ });
    expect(within(arbenRow).getByText('07:02')).toBeInTheDocument();
    expect(within(arbenRow).getByText('16:31')).toBeInTheDocument();
    expect(within(arbenRow).getByText('8:45')).toBeInTheDocument();
    expect(within(crew).getByRole('row', { name: /Lena Hoffmann/ })).toHaveTextContent('Still working');
    expect(within(crew).getByRole('row', { name: /Total/ })).toHaveTextContent('16:45');
    // Supervisors read their team's profiles; the link opens the profile page, which checks the scope itself.
    expect(within(crew).getByRole('link', { name: /Arben Krasniqi/ })).toHaveAttribute(
      'href',
      '/employees/e-2041',
    );

    expect(screen.getByText('2 photos')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reopen' })).not.toBeInTheDocument();
  });

  it('marks a draft and shows short empty lines instead of empty boxes', async () => {
    serve({
      '/api/v1/site-reports/{reportId}': reply({
        ...report,
        status: 'DRAFT',
        submittedBy: undefined,
        submittedAt: undefined,
        weather: undefined,
        workPerformed: undefined,
        quantities: [],
        obstructions: undefined,
        crew: [],
        crewWorkedMinutes: 0,
        photos: [],
      }),
    });
    renderAs(admin, <SiteReportPage id="r-1" />);

    expect(await screen.findByText('Draft: still being written')).toBeInTheDocument();
    for (const line of [
      'No weather recorded.',
      'No work described yet.',
      'No quantities recorded.',
      'Nothing reported.',
      'Nobody clocked in at this job site on this day.',
      'No photos.',
    ]) {
      expect(screen.getByText(line)).toBeInTheDocument();
    }
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reopen' })).not.toBeInTheDocument();
  });

  it('reopens a submitted report after confirmation, sending its version', async () => {
    let current: SiteReportResponse = report;
    serve({ '/api/v1/site-reports/{reportId}': () => reply(current) });
    const reopened: SiteReportResponse = {
      ...report,
      status: 'DRAFT',
      reopenedBy: { id: 'e-9005', employeeNumber: 'FG-9005', displayName: 'Admin Office' },
      reopenedAt: '2026-12-04T08:00:00Z',
      version: 8,
    };
    backend.POST.mockImplementation(async () => {
      current = reopened;
      return reply(reopened);
    });
    const success = vi.spyOn(notify, 'success');
    const user = userEvent.setup();
    renderAs(admin, <SiteReportPage id="r-1" />);

    await user.click(await screen.findByRole('button', { name: 'Reopen' }));
    const dialog = screen.getByRole('dialog', { name: 'Reopen this report?' });
    expect(dialog).toHaveTextContent('so Markus Vogel can change it in the app');
    await user.click(within(dialog).getByRole('button', { name: 'Reopen report' }));

    expect(backend.POST).toHaveBeenCalledWith('/api/v1/site-reports/{reportId}/reopen', {
      params: { path: { reportId: 'r-1' } },
      body: { version: 7 },
    });
    await waitFor(() => expect(success).toHaveBeenCalledWith('Report reopened. It is a draft again.'));
    expect(await screen.findByText('Reopened: back with the author')).toBeInTheDocument();
    expect(screen.getByText(/Reopened by Admin Office/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reopen' })).not.toBeInTheDocument();
  });

  it('lists the submission and the reopening in the order they happened', async () => {
    const office = { id: 'e-9005', employeeNumber: 'FG-9005', displayName: 'Admin Office' };
    const headerLines = async () => {
      const first = await screen.findByText(/Written by Markus Vogel/);
      return [...first.parentElement!.children].map((line) => line.textContent);
    };

    // Reopened and sent in again within the same minute: the instants decide the order, not the minutes shown.
    serve({
      '/api/v1/site-reports/{reportId}': reply({
        ...report,
        reopenedBy: office,
        reopenedAt: '2026-12-05T06:56:10Z',
        submittedAt: '2026-12-05T06:56:40Z',
      }),
    });
    const { unmount } = renderAs(supervisor, <SiteReportPage id="r-1" />);
    expect(await headerLines()).toEqual([
      'FTTH Leipzig-Gohlis · Thu, 3 Dec 2026 · Written by Markus Vogel',
      'Reopened by Admin Office · Sat, 5 Dec 2026 · 07:56',
      'Submitted again by Markus Vogel · Sat, 5 Dec 2026 · 07:56',
    ]);
    unmount();

    // Reopened and not sent in yet: the backend keeps the earlier submission, which comes first.
    serve({
      '/api/v1/site-reports/{reportId}': reply({
        ...report,
        status: 'DRAFT',
        reopenedBy: office,
        reopenedAt: '2026-12-05T06:56:10Z',
      }),
    });
    renderAs(supervisor, <SiteReportPage id="r-1" />);
    expect(await headerLines()).toEqual([
      'FTTH Leipzig-Gohlis · Thu, 3 Dec 2026 · Written by Markus Vogel',
      'Submitted by Markus Vogel · Thu, 3 Dec 2026 · 16:40',
      'Reopened by Admin Office · Sat, 5 Dec 2026 · 07:56',
    ]);
    expect(screen.getByText('Reopened: back with the author')).toBeInTheDocument();
  });

  it('says the report changed when someone else reopened it first', async () => {
    serve({ '/api/v1/site-reports/{reportId}': reply(report) });
    backend.POST.mockResolvedValue(problem(409, 'CONFLICT'));
    const user = userEvent.setup();
    renderAs(admin, <SiteReportPage id="r-1" />);

    await user.click(await screen.findByRole('button', { name: 'Reopen' }));
    await user.click(screen.getByRole('button', { name: 'Reopen report' }));
    expect(await screen.findByRole('dialog', { name: /changed/i })).toBeInTheDocument();
  });

  it('downloads the PDF through the dashboard server', async () => {
    serve({ '/api/v1/site-reports/{reportId}': reply(report) });
    const download = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(new Blob(['%PDF']), {
        status: 200,
        headers: { 'content-disposition': 'attachment; filename="site-report-2026-12-03.pdf"' },
      }),
    );
    URL.createObjectURL = vi.fn(() => 'blob:pdf');
    URL.revokeObjectURL = vi.fn();
    const user = userEvent.setup();
    renderAs(supervisor, <SiteReportPage id="r-1" />);

    await user.click(await screen.findByRole('button', { name: 'Download PDF' }));
    await waitFor(() =>
      expect(download).toHaveBeenCalledWith('/api/backend/api/v1/site-reports/r-1/pdf', {
        credentials: 'same-origin',
        cache: 'no-store',
      }),
    );
    download.mockRestore();
  });

  it('shows the not-found state for a report that does not exist', async () => {
    serve({ '/api/v1/site-reports/{reportId}': problem(404, 'NOT_FOUND') });
    renderAs(supervisor, <SiteReportPage id="missing" />);
    expect(await screen.findByText("This site report doesn't exist")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to site reports' })).toHaveAttribute(
      'href',
      '/site-reports',
    );
  });
});

describe('photo lightbox', () => {
  it('opens a photo, pages with the arrow keys, and returns focus to the last photo shown', async () => {
    serve({ '/api/v1/site-reports/{reportId}': reply(report) });
    const user = userEvent.setup();
    renderAs(supervisor, <SiteReportPage id="r-1" />);

    const thumbnail = await screen.findByRole('button', { name: 'Open photo 1: Gas line at no. 120' });
    const images = document.querySelectorAll('img');
    expect(images[0]).toHaveAttribute('src', '/api/backend/api/v1/site-reports/r-1/photos/ph-1/content');
    await user.click(thumbnail);

    const dialog = screen.getByRole('dialog', { name: 'Photo 1 of 2' });
    expect(
      within(dialog).getByRole('img', { name: 'Site photo 1: Gas line at no. 120' }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Uploaded by Markus Vogel/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Previous photo' })).toBeDisabled();

    await user.keyboard('{ArrowRight}');
    const second = screen.getByRole('dialog', { name: 'Photo 2 of 2' });
    expect(within(second).getByText('No caption')).toBeInTheDocument();
    expect(within(second).getByText(/Uploaded by Arben Krasniqi/)).toBeInTheDocument();
    expect(within(second).getByRole('button', { name: 'Next photo' })).toBeDisabled();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Open photo 2' })).toHaveFocus());
  });

  it('starts with focus on the dialog and keeps it there when the buttons reach the last photo', async () => {
    serve({ '/api/v1/site-reports/{reportId}': reply(report) });
    const user = userEvent.setup();
    renderAs(supervisor, <SiteReportPage id="r-1" />);

    await user.click(await screen.findByRole('button', { name: 'Open photo 1: Gas line at no. 120' }));
    const dialog = screen.getByRole('dialog', { name: 'Photo 1 of 2' });
    expect(dialog).toHaveFocus();

    // The next button turns disabled on the last photo; focus moves to the dialog, so the arrow keys still work.
    await user.click(within(dialog).getByRole('button', { name: 'Next photo' }));
    expect(screen.getByRole('dialog', { name: 'Photo 2 of 2' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('dialog', { name: 'Photo 1 of 2' })).toBeInTheDocument();
  });
});

describe('home card', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** The card at a given instant; the company calendar is Europe/Berlin. */
  function renderCardAt(instant: string, siteReports: DashboardSiteReports) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(instant));
    renderWithProviders(<SiteReportsHomeCard siteReports={siteReports} />);
    return screen.getByRole('region', { name: 'Site reports' });
  }

  it('links missing reports to the coverage week with yesterday, and today’s to the submitted list', () => {
    const card = renderCardAt('2026-12-05T09:00:00Z', { missingYesterday: 2, submittedToday: 1 });
    expect(within(card).getByRole('link', { name: /2 site reports missing for yesterday/ })).toHaveAttribute(
      'href',
      '/site-reports?view=coverage',
    );
    expect(within(card).getByRole('link', { name: /1 site report submitted today/ })).toHaveAttribute(
      'href',
      '/site-reports?status=SUBMITTED',
    );
  });

  it('opens the week before on a Monday, by the company’s calendar', () => {
    // 23:30 UTC on Sunday is already Monday 7 Dec in Berlin: yesterday is in the week of 30 Nov.
    const card = renderCardAt('2026-12-06T23:30:00Z', { missingYesterday: 1, submittedToday: 0 });
    expect(within(card).getByRole('link', { name: /1 site report missing for yesterday/ })).toHaveAttribute(
      'href',
      '/site-reports?view=coverage&week=2026-11-30',
    );
    expect(within(card).getByRole('link', { name: /No site reports submitted today/ })).toBeInTheDocument();
  });

  it('marks missing reports with the card’s one accent, and nothing when none are missing', () => {
    const warning = '.text-status-warning-text';
    const card = renderCardAt('2026-12-05T09:00:00Z', { missingYesterday: 3, submittedToday: 4 });
    expect(
      within(card)
        .getByRole('link', { name: /3 site reports missing/ })
        .querySelector(warning),
    ).not.toBeNull();
    expect(card.querySelectorAll(warning)).toHaveLength(1);
  });

  it('says calmly that nothing is missing', () => {
    const card = renderCardAt('2026-12-05T09:00:00Z', { missingYesterday: 0, submittedToday: 0 });
    expect(
      within(card).getByRole('link', { name: /No site reports missing for yesterday/ }),
    ).toBeInTheDocument();
    expect(card.querySelectorAll('.text-status-warning-text')).toHaveLength(0);
  });
});
