import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import type { CompanySettings, Permission, Role } from './api';
import { CompanySection } from './CompanySection';
import { durationText, parseDuration, parseWholeNumber } from './fields';
import { cellValue, changeCount, scopesFor, setCell, visibleAreas } from './permissionMatrix';
import { RolesSection } from './RolesSection';
import { visibleSections } from './sections';
import { SettingsLayout, SettingsSectionGuard } from './SettingsLayout';
import { WorkingTimeSection } from './WorkingTimeSection';

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/settings/company',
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

function problem(status: number, code: string, fieldErrors: { field: string; code: string }[] = []) {
  return {
    data: undefined,
    error: { type: 'about:blank', title: code, status, code, reference: 'ref-1', fieldErrors },
    response: new Response(null, { status }),
  };
}

const settings: CompanySettings = {
  companyName: 'fiberglass-aa GmbH',
  companyCity: 'Leipzig',
  supportEmail: 'office@fiberglass-aa.test',
  defaultHolidayRegion: 'DE-SN',
  defaultLanguage: 'de',
  defaultTimeZone: 'Europe/Berlin',
  defaultWorkScheduleId: 's-1',
  attendance: {
    autoStopUnconfirmedAtMidnight: true,
    breakAfterMinutes: 360,
    breakRequiredMinutes: 30,
    dailyLimitMinutes: 600,
    extendedBreakAfterMinutes: 540,
    extendedBreakRequiredMinutes: 45,
    largeClockSkewMinutes: 10,
    locationRequiredToStart: true,
    minBreakSeconds: 60,
    nearLimitMinutes: 570,
    overtimeRule: 'AFTER_WEEKLY_TARGET',
  },
  leave: {
    annualLeaveDays: 26,
    carryOverExpiryDay: 31,
    carryOverExpiryMonth: 3,
    halfDaysAllowed: false,
    sickCertificateDueWorkingDays: 1,
    sickCertificateMaxBytes: 10485760,
    sickCertificateRequiredFromDay: 1,
  },
  security: {
    mfaRequirement: 'PRIVILEGED',
    passwordMinLength: 12,
    lockoutAttempts: 5,
    lockoutMinutes: 15,
    webIdleTimeoutMinutes: 30,
  },
  updatedAt: '2026-12-01T08:00:00Z',
  version: 7,
};

function access(permissions: Access['permissions'], roles = ['ADMIN']): Access {
  return { userId: 'u-1', employeeId: 'e-1', roles, canUseDashboard: true, permissions };
}

const admin = access([
  { code: 'settings.manage' },
  { code: 'schedules.manage' },
  { code: 'roles.manage' },
  { code: 'employees.manage' },
]);

function renderAs(user: Access, ui: ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <AccessProvider access={user}>{ui}</AccessProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  for (const fn of Object.values(backend)) fn.mockReset();
  router.refresh.mockReset();
});

describe('settings fields', () => {
  it('writes and reads lengths of working time as h:mm', () => {
    expect(durationText(570)).toBe('9:30');
    expect(durationText(480)).toBe('8:00');
    expect(parseDuration('9:30')).toBe(570);
    expect(parseDuration(' 8 ')).toBe(480);
    expect(parseDuration('9:75')).toBeUndefined();
    expect(parseDuration('9.5')).toBeUndefined();
    expect(parseWholeNumber('26')).toBe(26);
    expect(parseWholeNumber('2.5')).toBeUndefined();
    expect(parseWholeNumber('')).toBeUndefined();
  });
});

describe('permission matrix', () => {
  const available = new Set([
    'leave.read.self',
    'leave.read.team',
    'leave.read.all',
    'leave.approve.team',
    'leave.approve.all',
    'leave.balances.manage.all',
    'teams.manage',
  ]);

  it('shows the widest scope a role holds, as the backend resolves it', () => {
    const cell = { base: 'leave.read' };
    expect(cellValue(cell, new Set(['leave.read.self', 'leave.read.all']))).toBe('ALL');
    expect(cellValue(cell, new Set(['leave.read.team']))).toBe('TEAM');
    expect(cellValue(cell, new Set())).toBe('NONE');
    expect(cellValue({ code: 'teams.manage', reach: 'ALL' }, new Set(['teams.manage']))).toBe('ALL');
  });

  it('offers only the scopes the backend has for a permission', () => {
    expect(scopesFor('leave.read', available)).toEqual(['SELF', 'TEAM', 'ALL']);
    expect(scopesFor('leave.approve', available)).toEqual(['TEAM', 'ALL']);
    expect(scopesFor('leave.balances.manage', available)).toEqual(['ALL']);
  });

  it('replaces one cell and keeps every other code as it was', () => {
    const before = new Set(['leave.read.self', 'leave.read.all', 'teams.manage', 'unknown.code']);
    const after = setCell(before, { base: 'leave.read' }, 'TEAM');
    expect([...after].sort()).toEqual(['leave.read.team', 'teams.manage', 'unknown.code']);
    expect([...setCell(after, { code: 'teams.manage', reach: 'ALL' }, 'NONE')].sort()).toEqual([
      'leave.read.team',
      'unknown.code',
    ]);
    expect(changeCount(before, after, ['unknown.code'])).toBe(1);
  });

  it('leaves out areas the backend has no permission for', () => {
    expect(visibleAreas(available).map((a) => a.key)).toEqual(['teams', 'leave', 'leaveBalances']);
  });
});

describe('settings sections', () => {
  it('shows each section only to the permissions it needs', () => {
    expect(visibleSections(admin).map((s) => s.slug)).toEqual([
      'company',
      'working-time',
      'leave',
      'location',
      'roles',
      'security',
    ]);
    expect(visibleSections(access([{ code: 'schedules.manage' }])).map((s) => s.slug)).toEqual([
      'working-time',
      'leave',
      'security',
    ]);
    expect(visibleSections(access([{ code: 'leave.approve', scope: 'TEAM' }]))).toEqual([]);
  });

  it('explains a missing permission instead of showing an empty page', () => {
    renderAs(
      access([{ code: 'leave.approve', scope: 'TEAM' }], ['SUPERVISOR']),
      <SettingsLayout>
        <p>content</p>
      </SettingsLayout>,
    );
    expect(screen.getByRole('heading', { name: 'You do not have access to Settings' })).toBeInTheDocument();
    expect(screen.queryByText('content')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Dashboard' })).toHaveAttribute('href', '/');
  });

  it('lists the permitted sections and marks the open one', () => {
    renderAs(
      admin,
      <SettingsLayout>
        <p>content</p>
      </SettingsLayout>,
    );
    const nav = screen.getAllByRole('navigation', { name: 'Settings sections' })[1]!;
    expect(within(nav).getByRole('link', { name: 'Company' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Roles and permissions' })).toHaveAttribute(
      'href',
      '/settings/roles',
    );
  });

  it('denies a section the role lacks', () => {
    renderAs(
      access([{ code: 'schedules.manage' }]),
      <SettingsSectionGuard slug="company">
        <p>company form</p>
      </SettingsSectionGuard>,
    );
    expect(screen.getByRole('heading', { name: 'You do not have access to Company' })).toBeInTheDocument();
    expect(screen.queryByText('company form')).not.toBeInTheDocument();
  });
});

describe('company settings', () => {
  it('saves the changed section with the loaded version and leaves the rest as stored', async () => {
    backend.GET.mockResolvedValue(reply(settings));
    backend.PUT.mockImplementation(async (_path: string, init: { body: Record<string, unknown> }) =>
      reply({ ...settings, ...init.body, version: 8 }),
    );
    const user = userEvent.setup();
    renderAs(admin, <CompanySection />);

    const name = await screen.findByLabelText('Company name');
    expect(name).toHaveValue('fiberglass-aa GmbH');
    expect(screen.getByText('All changes saved')).toBeInTheDocument();

    await user.clear(name);
    await user.type(name, 'fiberglass-aa Bau GmbH');
    await user.clear(screen.getByLabelText(/Phone/));
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(backend.PUT).toHaveBeenCalledTimes(1));
    const [path, init] = backend.PUT.mock.calls[0]!;
    expect(path).toBe('/api/v1/company-settings');
    expect(init.body).toMatchObject({
      companyName: 'fiberglass-aa Bau GmbH',
      companyCity: 'Leipzig',
      attendance: settings.attendance,
      leave: settings.leave,
      security: settings.security,
      version: 7,
    });
    expect(init.body).not.toHaveProperty('supportPhone', '');
    expect(await screen.findByText('All changes saved')).toBeInTheDocument();
  });

  it('checks the email before saving', async () => {
    backend.GET.mockResolvedValue(reply(settings));
    const user = userEvent.setup();
    renderAs(admin, <CompanySection />);
    const email = await screen.findByLabelText(/Contact email/);
    await user.clear(email);
    await user.type(email, 'office@');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Enter an email address such as office@example.com.')).toBeInTheDocument();
    expect(backend.PUT).not.toHaveBeenCalled();
  });

  it('offers to reload when someone saved the settings in the meantime', async () => {
    backend.GET.mockResolvedValueOnce(reply(settings)).mockResolvedValue(
      reply({ ...settings, companyName: 'Saved elsewhere GmbH', version: 8 }),
    );
    backend.PUT.mockResolvedValue(problem(409, 'CONFLICT'));
    const user = userEvent.setup();
    renderAs(admin, <CompanySection />);
    const name = await screen.findByLabelText('Company name');
    await user.type(name, ' X');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    const dialog = await screen.findByRole('dialog', { name: 'This record was changed elsewhere' });
    await user.click(within(dialog).getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(screen.getByLabelText('Company name')).toHaveValue('Saved elsewhere GmbH'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('puts the backend field errors on the fields', async () => {
    backend.GET.mockResolvedValue(reply(settings));
    backend.PUT.mockResolvedValue(
      problem(400, 'VALIDATION_FAILED', [{ field: 'companyName', code: 'TOO_LONG' }]),
    );
    const user = userEvent.setup();
    renderAs(admin, <CompanySection />);
    await user.type(await screen.findByLabelText('Company name'), ' X');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('This is too long.')).toBeInTheDocument();
  });
});

describe('working time settings', () => {
  it('refuses a notice after the daily limit before asking the backend', async () => {
    backend.GET.mockImplementation(async (path: string) =>
      path === '/api/v1/work-schedules' ? reply([]) : reply(settings),
    );
    const user = userEvent.setup();
    renderAs(admin, <WorkingTimeSection />);
    const notice = await screen.findByLabelText('Long-day notice in the app');
    expect(notice).toHaveValue('9:30');
    await user.clear(notice);
    await user.type(notice, '10:30');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('The notice must come before the daily limit.')).toBeInTheDocument();
    expect(backend.PUT).not.toHaveBeenCalled();
  });

  it('sends the times in minutes', async () => {
    backend.GET.mockImplementation(async (path: string) =>
      path === '/api/v1/work-schedules' ? reply([]) : reply(settings),
    );
    backend.PUT.mockImplementation(async (_path: string, init: { body: Record<string, unknown> }) =>
      reply({ ...settings, ...init.body, version: 8 }),
    );
    const user = userEvent.setup();
    renderAs(admin, <WorkingTimeSection />);
    const limit = await screen.findByLabelText('Daily limit · “Still working?” check');
    await user.clear(limit);
    await user.type(limit, '10:15');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(backend.PUT).toHaveBeenCalled());
    expect(backend.PUT.mock.calls[0]![1].body.attendance).toEqual({
      ...settings.attendance,
      dailyLimitMinutes: 615,
    });
  });

  it('lists the schedules with their days and hours', async () => {
    backend.GET.mockImplementation(async (path: string) =>
      path === '/api/v1/work-schedules'
        ? reply([
            {
              id: 's-1',
              name: 'Full time',
              active: true,
              version: 1,
              weeklyMinutes: 2400,
              days: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'].map((dayOfWeek) => ({
                dayOfWeek,
                targetMinutes: 480,
              })),
            },
          ])
        : reply(settings),
    );
    renderAs(admin, <WorkingTimeSection />);
    const row = (await screen.findByText('Full time')).closest('tr')!;
    expect(within(row).getByText('Default')).toBeInTheDocument();
    expect(within(row).getByText('Mon – Fri')).toBeInTheDocument();
    expect(within(row).getByText('8 h')).toBeInTheDocument();
    expect(within(row).getByText('40 h')).toBeInTheDocument();
  });
});

describe('roles and permissions', () => {
  const permissions: Permission[] = [
    'leave.read.self',
    'leave.read.team',
    'leave.read.all',
    'leave.approve.team',
    'leave.approve.all',
    'teams.manage',
  ].map((code) => ({ code, description: code }));
  const supervisor: Role = {
    id: 'r-1',
    code: 'SUPERVISOR',
    name: 'Supervisor',
    system: true,
    version: 3,
    permissions: ['leave.read.team', 'leave.approve.team'],
  };

  it('shows what a role may do and saves a changed cell', async () => {
    backend.GET.mockImplementation(async (path: string) =>
      path === '/api/v1/permissions' ? reply(permissions) : reply([supervisor]),
    );
    backend.PUT.mockResolvedValue(reply({ ...supervisor, version: 4 }));
    const user = userEvent.setup();
    renderAs(admin, <RolesSection />);

    const leaveRow = (await screen.findByRole('rowheader', { name: 'Leave requests' })).closest('tr')!;
    expect(within(leaveRow).getAllByText('Team')).toHaveLength(2);
    expect(screen.queryByRole('rowheader', { name: 'Audit log' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit permissions' }));
    await user.click(screen.getByRole('checkbox', { name: 'Teams · Edit' }));
    expect(screen.getByText('1 unsaved change')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save role' }));

    await waitFor(() => expect(backend.PUT).toHaveBeenCalled());
    const [path, init] = backend.PUT.mock.calls[0]!;
    expect(path).toBe('/api/v1/roles/{roleId}');
    expect(init.params.path.roleId).toBe('r-1');
    expect(init.body).toEqual({
      name: 'Supervisor',
      permissions: ['leave.approve.team', 'leave.read.team', 'teams.manage'],
      version: 3,
    });
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  });

  it('never offers to edit the Super administrator', async () => {
    backend.GET.mockImplementation(async (path: string) =>
      path === '/api/v1/permissions'
        ? reply(permissions)
        : reply([{ ...supervisor, id: 'r-0', code: 'SUPER_ADMIN', name: 'Super administrator' }]),
    );
    renderAs(admin, <RolesSection />);
    expect(
      await screen.findByText('The Super administrator always has every permission. It can’t be changed.', {
        normalizer: (text) => text.replace("'", '’'),
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit permissions' })).not.toBeInTheDocument();
  });
});
