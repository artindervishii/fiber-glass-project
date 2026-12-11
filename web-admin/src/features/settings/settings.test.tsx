import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import type { CompanySettings, Permission, Role } from './api';
import { CompanySection } from './CompanySection';
import { durationText, parseDuration, parseWholeNumber, scheduleDay } from './fields';
import { cellValue, changeCount, scopesFor, setCell, visibleAreas } from './permissionMatrix';
import { RolesSection } from './RolesSection';
import { SecuritySection } from './SecuritySection';
import { visibleSections } from './sections';
import { SettingsLayout, SettingsSectionGuard } from './SettingsLayout';
import { WorkingTimeSection } from './WorkingTimeSection';

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/settings/company',
}));

/** Toasts, which need the app's Toaster to show. */
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() }));
vi.mock('@/components/feedback/Toaster', () => ({ notify: toast, Toaster: () => null }));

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
    temporaryPasswordHours: 72,
    invitationValidityHours: 168,
  },
  workReminders: { enabled: true, followUpMinutes: 15 },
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
  for (const fn of Object.values(toast)) fn.mockReset();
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

  describe('a schedule day with start and end', () => {
    const day = scheduleDay(
      { number: () => 'number', duration: () => 'duration' },
      { time: 'time', pair: 'pair', differ: 'differ' },
    );
    const issues = (input: { target: string; start?: string; end?: string }) =>
      (day.safeParse(input).error?.issues ?? []).map((issue) => `${issue.path.join('.')}:${issue.message}`);

    it('sends both times with the target, an end before the start included (next day)', () => {
      expect(day.parse({ target: '8:00', start: '07:00', end: '15:30' })).toEqual({
        targetMinutes: 480,
        startTime: '07:00',
        endTime: '15:30',
      });
      expect(day.parse({ target: '8', start: '22:00', end: '06:00' })).toEqual({
        targetMinutes: 480,
        startTime: '22:00',
        endTime: '06:00',
      });
    });

    it('sends no times when both are empty or the day is not a working day', () => {
      expect(day.parse({ target: '8:00', start: '', end: '' })).toEqual({ targetMinutes: 480 });
      expect(day.parse({ target: '8:00' })).toEqual({ targetMinutes: 480 });
      expect(day.parse({ target: '0:00', start: '07:00', end: '' })).toEqual({ targetMinutes: 0 });
    });

    it('asks for both times, different times and HH:mm', () => {
      expect(issues({ target: '8:00', start: '07:00', end: '' })).toEqual(['end:pair']);
      expect(issues({ target: '8:00', start: '', end: '15:30' })).toEqual(['start:pair']);
      expect(issues({ target: '8:00', start: '07:00', end: '07:00' })).toEqual(['end:differ']);
      expect(issues({ target: '8:00', start: '7:00', end: '24:00' })).toEqual(['start:time', 'end:time']);
      expect(issues({ target: '25:00', start: '07:00', end: '15:30' })).toEqual(['target:duration']);
    });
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
    expect(visibleSections(access([{ code: 'leave.approve', scope: 'TEAM' }])).map((s) => s.slug)).toEqual([
      'security',
    ]);
  });

  it('gives an account without company settings only its own security', () => {
    renderAs(
      access([{ code: 'leave.approve', scope: 'TEAM' }], ['SUPERVISOR']),
      <SettingsLayout>
        <p>content</p>
      </SettingsLayout>,
    );
    expect(screen.getByText('Your password, two-step verification and sessions')).toBeInTheDocument();
    const nav = screen.getAllByRole('navigation', { name: 'Settings sections' })[1]!;
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/settings/security']);
    expect(screen.getByText('content')).toBeInTheDocument();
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
    // Long typing: skip the per-keystroke timer so the test stays fast on a busy machine.
    const user = userEvent.setup({ delay: null });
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

describe('company register, address and logo', () => {
  const registered: CompanySettings = {
    ...settings,
    commercialRegister: 'HRB 31874',
    addressStreet: 'Torgauer Straße 231',
    addressPostcode: '04347',
    addressCountry: 'DE',
  };
  const logo = {
    contentType: 'image/png',
    width: 512,
    height: 512,
    sizeBytes: 20480,
    updatedAt: '2026-12-04T08:00:00Z',
  };

  function fileInput(): HTMLInputElement {
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('No file input');
    return input;
  }

  it('sends an emptied address field as an empty string, which clears it, and keeps the others', async () => {
    backend.GET.mockResolvedValue(reply(registered));
    backend.PUT.mockImplementation(async (_path: string, init: { body: Record<string, unknown> }) =>
      reply({ ...registered, ...init.body, version: 8 }),
    );
    const user = userEvent.setup();
    renderAs(admin, <CompanySection />);

    const street = await screen.findByLabelText(/Street and number/);
    expect(street).toHaveValue('Torgauer Straße 231');
    expect(screen.getByLabelText(/Commercial register/)).toHaveValue('HRB 31874');
    expect(screen.getByLabelText(/Country/)).toHaveTextContent('Germany');
    await user.clear(street);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(backend.PUT).toHaveBeenCalledTimes(1));
    expect(backend.PUT.mock.calls[0]![1].body).toMatchObject({
      commercialRegister: 'HRB 31874',
      addressStreet: '',
      addressPostcode: '04347',
      companyCity: 'Leipzig',
      addressCountry: 'DE',
      version: 7,
    });
  });

  it('uploads a logo as multipart and shows it through the dashboard server', async () => {
    backend.GET.mockResolvedValue(reply(settings));
    backend.PUT.mockResolvedValue(reply(logo));
    const user = userEvent.setup();
    renderAs(admin, <CompanySection />);
    expect(await screen.findByText('No logo yet')).toBeInTheDocument();

    const file = new File(['png'], 'logo.png', { type: 'image/png' });
    await user.upload(fileInput(), file);

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Logo saved.'));
    const [path, init] = backend.PUT.mock.calls[0]!;
    expect(path).toBe('/api/v1/company-settings/logo');
    expect((init.bodySerializer() as FormData).get('file')).toBe(file);
    const image = screen.getByRole('img', { name: 'fiberglass-aa GmbH logo' });
    expect(image).toHaveAttribute(
      'src',
      `/api/backend/api/v1/company-settings/logo?v=${encodeURIComponent(logo.updatedAt)}`,
    );
    expect(screen.getByText(/512 × 512 px/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replace' })).toBeInTheDocument();
  });

  it('explains a logo the backend refuses and one that is not PNG or JPEG', async () => {
    backend.GET.mockResolvedValue(reply(settings));
    backend.PUT.mockResolvedValue(problem(400, 'VALIDATION_FAILED', [{ field: 'file', code: 'TOO_SMALL' }]));
    const user = userEvent.setup({ applyAccept: false });
    renderAs(admin, <CompanySection />);
    await screen.findByText('No logo yet');

    await user.upload(fileInput(), new File(['png'], 'small.png', { type: 'image/png' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('The logo needs at least 256 px on each side.'),
    );

    await user.upload(fileInput(), new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }));
    expect(toast.error).toHaveBeenLastCalledWith('Choose a PNG or JPEG image.');
    expect(backend.PUT).toHaveBeenCalledTimes(1);
  });

  it('removes the logo at once, apart from the form', async () => {
    backend.GET.mockResolvedValue(reply({ ...settings, logo }));
    backend.DELETE.mockResolvedValue(reply(undefined, 204));
    const user = userEvent.setup();
    renderAs(admin, <CompanySection />);
    await user.click(await screen.findByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Logo removed.'));
    expect(backend.DELETE).toHaveBeenCalledWith('/api/v1/company-settings/logo');
    expect(screen.getByText('No logo yet')).toBeInTheDocument();
    expect(screen.getByText('All changes saved')).toBeInTheDocument();
  });
});

describe('security settings', () => {
  const sessions = [
    {
      id: 's-2',
      clientType: 'MOBILE',
      current: false,
      deviceName: 'Pixel 9',
      signedInAt: '2026-11-24T07:00:00Z',
      lastActiveAt: '2026-11-30T17:42:00Z',
    },
    {
      id: 's-1',
      clientType: 'WEB',
      current: true,
      deviceName: 'Web dashboard · Chrome on Windows',
      signedInAt: '2026-12-04T07:00:00Z',
      lastActiveAt: '2026-12-04T09:00:00Z',
    },
  ];

  function backendWith(mine: typeof sessions) {
    backend.GET.mockImplementation(async (path: string) => {
      if (path === '/api/v1/me/sessions') return reply(mine);
      if (path === '/api/v1/auth/mfa')
        return reply({ enabled: false, required: false, recoveryCodesRemaining: 0 });
      return reply(settings);
    });
  }

  it('lists my sessions, the current one first, and signs out another one', async () => {
    backendWith(sessions);
    backend.DELETE.mockResolvedValue(reply(undefined, 204));
    const user = userEvent.setup();
    renderAs(admin, <SecuritySection />);

    const rows = (await screen.findAllByRole('row')).slice(1);
    expect(rows[0]).toHaveTextContent('Web dashboard · Chrome on Windows');
    expect(rows[0]).toHaveTextContent('This device');
    expect(rows[0]).toHaveTextContent('Active now');
    expect(within(rows[0]!).getByText('Current')).toBeInTheDocument();
    expect(within(rows[0]!).queryByRole('button')).not.toBeInTheDocument();
    expect(rows[1]).toHaveTextContent('Signed in 24 Nov');

    await user.click(within(rows[1]!).getByRole('button', { name: 'Sign out Pixel 9' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Session signed out.'));
    expect(backend.DELETE).toHaveBeenCalledWith('/api/v1/me/sessions/{sessionId}', {
      params: { path: { sessionId: 's-2' } },
    });

    await user.click(screen.getByRole('button', { name: 'Sign out all other sessions' }));
    await waitFor(() => expect(backend.POST).toHaveBeenCalledWith('/api/v1/me/sessions/revoke-others'));
  });

  it('shows the sessions without the company rules to accounts that may not change them', async () => {
    backendWith([sessions[1]!]);
    renderAs(access([]), <SecuritySection />);
    expect(await screen.findByText('This device')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out all other sessions' })).toBeDisabled();
    expect(screen.queryByLabelText(/Sign out after inactivity/)).not.toBeInTheDocument();
    expect(backend.GET).not.toHaveBeenCalledWith('/api/v1/company-settings', expect.anything());
  });

  it('lets every account change its own password and reloads its sessions', async () => {
    backendWith([sessions[1]!]);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ minLength: 12, maxLength: 64, resetLinkValidMinutes: 60 })),
    );
    backend.POST.mockResolvedValueOnce(
      problem(400, 'VALIDATION_FAILED', [{ field: 'currentPassword', code: 'INVALID' }]),
    );
    const user = userEvent.setup();
    renderAs(access([]), <SecuritySection />);

    await user.click(await screen.findByRole('button', { name: 'Change password' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change password' });
    await user.type(within(dialog).getByLabelText('Current password'), 'old-password-1');
    await user.type(within(dialog).getByLabelText('New password'), 'a-new-password-1');
    await user.type(within(dialog).getByLabelText('Repeat new password'), 'a-new-password-1');
    await user.click(within(dialog).getByRole('button', { name: 'Change password' }));
    expect(await within(dialog).findByText('The current password is not correct.')).toBeInTheDocument();

    backend.POST.mockResolvedValueOnce(reply(undefined, 204));
    const sessionLoads = backend.GET.mock.calls.filter(([path]) => path === '/api/v1/me/sessions').length;
    await user.click(within(dialog).getByRole('button', { name: 'Change password' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Password changed. Your other sessions were signed out.'),
    );
    expect(backend.POST).toHaveBeenLastCalledWith('/api/v1/auth/password', {
      body: { currentPassword: 'old-password-1', newPassword: 'a-new-password-1' },
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        backend.GET.mock.calls.filter(([path]) => path === '/api/v1/me/sessions').length,
      ).toBeGreaterThan(sessionLoads),
    );
    vi.unstubAllGlobals();
  });

  it('sets how long temporary passwords and activation links work, from 1 to 720 hours', async () => {
    backendWith(sessions);
    backend.PUT.mockImplementation(async (_path: string, init: { body: Record<string, unknown> }) =>
      reply({ ...settings, ...init.body, version: 8 }),
    );
    const user = userEvent.setup();
    renderAs(admin, <SecuritySection />);
    const temporary = await screen.findByLabelText(/Temporary passwords work for/);
    const invitation = screen.getByLabelText(/Activation links work for/);
    expect(temporary).toHaveValue('72');
    expect(invitation).toHaveValue('168');

    await user.clear(invitation);
    await user.type(invitation, '721');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Enter a whole number from 1 to 720.')).toBeInTheDocument();
    expect(backend.PUT).not.toHaveBeenCalled();

    await user.clear(invitation);
    await user.type(invitation, '48');
    await user.clear(temporary);
    await user.type(temporary, '24');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(backend.PUT).toHaveBeenCalledTimes(1));
    expect(backend.PUT.mock.calls[0]![1].body).toMatchObject({
      security: { temporaryPasswordHours: 24, invitationValidityHours: 48, passwordMinLength: 12 },
    });
  });

  it('keeps the inactivity window within 15 to 720 minutes', async () => {
    backendWith(sessions);
    const user = userEvent.setup();
    renderAs(admin, <SecuritySection />);
    const idle = await screen.findByLabelText(/Sign out after inactivity/);
    await user.clear(idle);
    await user.type(idle, '10');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Enter a whole number from 15 to 720.')).toBeInTheDocument();
    expect(backend.PUT).not.toHaveBeenCalled();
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

  it('saves the work reminder settings and keeps the follow-up within 5 to 120 minutes', async () => {
    backend.GET.mockImplementation(async (path: string) =>
      path === '/api/v1/work-schedules' ? reply([]) : reply(settings),
    );
    backend.PUT.mockImplementation(async (_path: string, init: { body: Record<string, unknown> }) =>
      reply({ ...settings, ...init.body, version: 8 }),
    );
    const user = userEvent.setup();
    renderAs(admin, <WorkingTimeSection />);
    const reminders = await screen.findByRole('switch', { name: 'Clock-in and clock-out reminders' });
    expect(reminders).toBeChecked();
    const followUp = screen.getByLabelText('Follow-up reminder');
    expect(followUp).toHaveValue('15');

    await user.clear(followUp);
    await user.type(followUp, '2');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Enter a whole number from 5 to 120.')).toBeInTheDocument();
    expect(backend.PUT).not.toHaveBeenCalled();

    await user.clear(followUp);
    await user.type(followUp, '30');
    await user.click(reminders);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(backend.PUT).toHaveBeenCalled());
    const body = backend.PUT.mock.calls[0]![1].body;
    expect(body.workReminders).toEqual({ enabled: false, followUpMinutes: 30 });
    expect(body.attendance).toEqual(settings.attendance);
  });

  it('keeps the work reminder settings when another section saves', async () => {
    backend.GET.mockResolvedValue(
      reply({ ...settings, workReminders: { enabled: false, followUpMinutes: 45 } }),
    );
    backend.PUT.mockImplementation(async (_path: string, init: { body: Record<string, unknown> }) =>
      reply({ ...settings, ...init.body, version: 8 }),
    );
    const user = userEvent.setup({ delay: null });
    renderAs(admin, <CompanySection />);
    const name = await screen.findByLabelText('Company name');
    await user.type(name, ' Bau');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(backend.PUT).toHaveBeenCalled());
    expect(backend.PUT.mock.calls[0]![1].body.workReminders).toEqual({ enabled: false, followUpMinutes: 45 });
  });

  it('adds a schedule with start and end times only on the days that have them', async () => {
    backend.GET.mockImplementation(async (path: string) =>
      path === '/api/v1/work-schedules' ? reply([]) : reply(settings),
    );
    backend.POST.mockImplementation(async (_path: string, init: { body: Record<string, unknown> }) =>
      reply({ id: 's-9', active: true, version: 0, weeklyMinutes: 960, ...init.body }),
    );
    const user = userEvent.setup({ delay: null });
    renderAs(admin, <WorkingTimeSection />);
    await user.click(await screen.findByRole('button', { name: 'Add schedule' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Name'), 'Early shift');
    for (const day of ['Monday', 'Tuesday']) {
      const target = within(dialog).getByLabelText(`${day} · Target`);
      await user.clear(target);
      await user.type(target, '8:00');
    }
    await user.type(within(dialog).getByLabelText('Monday · Start'), '07:00');
    await user.click(within(dialog).getByRole('button', { name: 'Add schedule' }));
    expect(
      await within(dialog).findByText('Enter both start and end, or leave both empty.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Monday · End')).toHaveAttribute('aria-invalid', 'true');
    expect(backend.POST).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText('Monday · End'), '15:30');
    await user.click(within(dialog).getByRole('button', { name: 'Add schedule' }));
    await waitFor(() => expect(backend.POST).toHaveBeenCalled());
    const days = backend.POST.mock.calls[0]![1].body.days;
    expect(days[0]).toEqual({
      dayOfWeek: 'MONDAY',
      targetMinutes: 480,
      startTime: '07:00',
      endTime: '15:30',
    });
    expect(days[1]).toEqual({ dayOfWeek: 'TUESDAY', targetMinutes: 480 });
    expect(days[2]).toEqual({ dayOfWeek: 'WEDNESDAY', targetMinutes: 0 });
  });

  it('shows the backend’s verdict on a day’s times next to that day', async () => {
    backend.GET.mockImplementation(async (path: string) =>
      path === '/api/v1/work-schedules' ? reply([]) : reply(settings),
    );
    backend.POST.mockResolvedValue(
      problem(400, 'VALIDATION_FAILED', [{ field: 'days[2].endTime', code: 'INVALID' }]),
    );
    const user = userEvent.setup({ delay: null });
    renderAs(admin, <WorkingTimeSection />);
    await user.click(await screen.findByRole('button', { name: 'Add schedule' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Name'), 'Late shift');
    await user.click(within(dialog).getByRole('button', { name: 'Add schedule' }));
    expect(await within(dialog).findByText('This value is not valid.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Wednesday · End')).toHaveAttribute('aria-invalid', 'true');
    expect(toast.error).not.toHaveBeenCalled();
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
                startTime: '07:00',
                endTime: '15:30',
              })),
            },
            {
              id: 's-2',
              name: 'Part time',
              active: true,
              version: 1,
              weeklyMinutes: 960,
              days: [
                { dayOfWeek: 'MONDAY', targetMinutes: 480, startTime: '07:00', endTime: '15:30' },
                { dayOfWeek: 'TUESDAY', targetMinutes: 480 },
              ],
            },
          ])
        : reply(settings),
    );
    renderAs(admin, <WorkingTimeSection />);
    const row = (await screen.findByText('Full time')).closest('tr')!;
    expect(within(row).getByText('Default')).toBeInTheDocument();
    expect(within(row).getByText('Mon – Fri')).toBeInTheDocument();
    expect(within(row).getByText('07:00 – 15:30')).toBeInTheDocument();
    const partTime = screen.getByText('Part time').closest('tr')!;
    expect(within(partTime).getByText('Different times')).toBeInTheDocument();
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

  it('describes built-in roles in the reading language and custom roles in their own words', async () => {
    const siteLead: Role = {
      id: 'r-9',
      code: 'SITE_LEAD',
      name: 'Site lead',
      description: 'Leads one job site',
      system: false,
      version: 1,
      permissions: [],
    };
    backend.GET.mockImplementation(async (path: string) =>
      path === '/api/v1/permissions'
        ? reply(permissions)
        : reply([{ ...supervisor, description: 'Text stored by the backend' }, siteLead]),
    );
    renderAs(admin, <RolesSection />);

    expect(
      await screen.findByText('Sees and approves records of the teams they supervise.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Leads one job site')).toBeInTheDocument();
    expect(screen.queryByText('Text stored by the backend')).not.toBeInTheDocument();
  });

  it('shows how many active users hold each role and the first of them', async () => {
    const people = [
      {
        id: 'e-2',
        active: true,
        displayName: 'Markus Vogel',
        firstName: 'Markus',
        lastName: 'Vogel',
        employeeNumber: 'FG-0102',
        team: { id: 't-4', name: 'Crew 4' },
      },
      {
        id: 'e-3',
        active: true,
        displayName: 'Sven Richter',
        firstName: 'Sven',
        lastName: 'Richter',
        employeeNumber: 'FG-0103',
      },
    ];
    backend.GET.mockImplementation(
      async (path: string, init?: { params?: { query?: { size?: number } } }) => {
        if (path === '/api/v1/permissions') return reply(permissions);
        if (path === '/api/v1/roles') return reply([supervisor]);
        const size = init?.params?.query?.size ?? 20;
        return reply({ items: people.slice(0, size), page: 0, size, totalItems: 8, totalPages: 1 });
      },
    );
    const reader = access([...admin.permissions, { code: 'employees.read', scope: 'ALL' }]);
    renderAs(reader, <RolesSection />);

    expect(await screen.findByRole('link', { name: /Markus Vogel/ })).toHaveAttribute(
      'href',
      '/employees/e-2',
    );
    expect(screen.getByText('Crew 4')).toBeInTheDocument();
    expect(screen.getByText('FG-0103')).toBeInTheDocument();
    expect(screen.getByText('2 of 8 shown')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Supervisor.*8 users/ })).toBeInTheDocument();
    expect(screen.getByText('8 users · 2 permissions')).toBeInTheDocument();
    expect(backend.GET).toHaveBeenCalledWith('/api/v1/employees', {
      params: { query: { role: 'SUPERVISOR', active: true, page: 0, size: 1, sort: ['lastName,asc'] } },
      signal: expect.any(AbortSignal),
    });
  });

  it('leaves out the users to accounts that may not list every employee', async () => {
    backend.GET.mockImplementation(async (path: string) =>
      path === '/api/v1/permissions' ? reply(permissions) : reply([supervisor]),
    );
    renderAs(admin, <RolesSection />);
    const heading = await screen.findByRole('heading', { name: 'Supervisor' });
    expect(within(heading.closest('section')!).getByText('2 permissions')).toBeInTheDocument();
    expect(screen.queryByText('Users with this role')).not.toBeInTheDocument();
    expect(backend.GET).not.toHaveBeenCalledWith('/api/v1/employees', expect.anything());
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
