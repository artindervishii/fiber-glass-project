import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import { AddEmployee } from './AddEmployee';
import type { Employee, Invitation } from './api';
import { AccountCard } from './profile/AccountCard';

/** Backend calls through the typed client. */
const backend = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), DELETE: vi.fn() }));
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

function problem(status: number, code: string, fieldErrors?: { field: string; code: string }[]) {
  return {
    data: undefined,
    error: { type: 'about:blank', title: code, status, code, reference: 'ref-1', fieldErrors },
    response: new Response(null, { status }),
  };
}

const admin: Access = {
  userId: 'u-1',
  employeeId: 'e-9004',
  roles: ['ADMIN'],
  canUseDashboard: true,
  permissions: [
    { code: 'employees.read', scope: 'ALL' },
    { code: 'employees.manage', scope: 'ALL' },
  ],
};

const supervisor: Access = {
  ...admin,
  roles: ['SUPERVISOR'],
  permissions: [{ code: 'employees.read', scope: 'TEAM' }],
};

const invitation: Invitation = {
  status: 'PENDING',
  sentTo: 'ilir.berisha@example.com',
  sentAt: '2026-12-04T09:00:05Z',
  expiresAt: '2026-12-11T09:00:05Z',
  delivered: false,
  deliveryStatus: 'FAILED',
  deliveryUpdatedAt: '2026-12-04T09:20:00Z',
};

const employee: Employee = {
  id: 'e-31',
  firstName: 'Ilir',
  lastName: 'Berisha',
  displayName: 'Ilir Berisha',
  employeeNumber: 'FG-2050',
  email: 'ilir.berisha@example.com',
  active: true,
  roles: ['EMPLOYEE'],
  supervisedTeams: [],
  holidayRegion: 'DE-SN',
  timeZone: 'Europe/Berlin',
  workSchedule: { id: 'ws-1', name: 'Full time 40 h (Mon–Fri)', weeklyMinutes: 2400 },
  createdAt: '2026-12-04T09:00:00Z',
  updatedAt: '2026-12-04T09:00:00Z',
  version: 0,
  account: {
    userId: 'u-31',
    status: 'ACTIVE',
    mfaEnabled: false,
    mustChangePassword: true,
    setupState: 'INVITATION_PENDING',
    invitation,
  },
};

/** The public password rules the dashboard server passes on (`GET /api/auth/password/policy`). */
const policyFetch = vi.fn(async () =>
  Response.json({ minLength: 12, maxLength: 64, resetLinkValidMinutes: 60 }),
);

function renderWith(ui: ReactElement, access: Access = admin) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <AccessProvider access={access}>{ui}</AccessProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  backend.GET.mockReset();
  backend.POST.mockReset();
  toasts.success.mockReset();
  policyFetch.mockClear();
  vi.stubGlobal('fetch', policyFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the account card', () => {
  it('shows how far the account is set up and why the welcome email did not arrive', () => {
    renderWith(<AccountCard employee={employee} />);

    expect(screen.getByText('Invited')).toBeInTheDocument();
    expect(screen.getByText(/The activation link works until/)).toBeInTheDocument();
    expect(screen.getByText("Couldn't send")).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Resend it, or copy the activation link');
    for (const action of [
      'Resend invitation',
      'Copy activation link',
      'New temporary password',
      'Revoke invitation',
    ]) {
      expect(screen.getByRole('button', { name: action })).toBeInTheDocument();
    }
  });

  it('shows a welcome email still being sent', () => {
    renderWith(
      <AccountCard
        employee={{
          ...employee,
          account: { ...employee.account!, invitation: { ...invitation, deliveryStatus: 'PENDING' } },
        }}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Sending…');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('only reports the problem to someone who cannot manage accounts', () => {
    renderWith(<AccountCard employee={employee} />, supervisor);

    expect(screen.getByRole('alert')).toHaveTextContent('An administrator can resend it');
    expect(screen.queryByRole('button', { name: 'Resend invitation' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New temporary password' })).not.toBeInTheDocument();
  });

  it('offers no onboarding actions once the employee chose a password', () => {
    renderWith(
      <AccountCard
        employee={{
          ...employee,
          account: {
            ...employee.account!,
            setupState: 'ACTIVE',
            mustChangePassword: false,
            invitation: {
              ...invitation,
              status: 'ACCEPTED',
              deliveryStatus: 'SENT',
              acceptedAt: '2026-12-05T07:00:00Z',
            },
          },
        }}
      />,
    );

    expect(screen.getByText('Set up')).toBeInTheDocument();
    expect(screen.getByText('Accepted')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resend invitation' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy activation link' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New temporary password' })).not.toBeInTheDocument();
  });

  it('resends the welcome email', async () => {
    backend.POST.mockResolvedValue(reply({ ...invitation, deliveryStatus: 'PENDING' }));
    const user = userEvent.setup();
    renderWith(<AccountCard employee={employee} />);

    await user.click(screen.getByRole('button', { name: 'Resend invitation' }));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith('Invitation sent to ilir.berisha@example.com.'),
    );
    expect(backend.POST).toHaveBeenCalledWith('/api/v1/employees/{employeeId}/invitation', {
      params: { path: { employeeId: 'e-31' } },
      body: { delivery: 'EMAIL' },
    });
  });

  it('says when too many invitations were sent', async () => {
    backend.POST.mockResolvedValue(problem(429, 'RATE_LIMITED'));
    const user = userEvent.setup();
    renderWith(<AccountCard employee={employee} />);

    await user.click(screen.getByRole('button', { name: 'Resend invitation' }));
    expect(
      await screen.findByText('Too many links for this account in the last hour. Try again later.'),
    ).toBeInTheDocument();
  });
});

describe('a new temporary password', () => {
  async function openDialog() {
    const user = userEvent.setup();
    renderWith(<AccountCard employee={employee} />);
    await user.click(screen.getByRole('button', { name: 'New temporary password' }));
    const dialog = await screen.findByRole('dialog', { name: 'New temporary password for Ilir Berisha' });
    return { user, dialog };
  }

  it('is generated and shown once, with when it stops working', async () => {
    backend.POST.mockResolvedValue(
      reply({ oneTimePassword: 'moss-gate-41-reed', expiresAt: '2026-12-06T09:00:00Z' }),
    );
    const { user, dialog } = await openDialog();

    await user.click(within(dialog).getByRole('button', { name: 'Generate password' }));
    expect(backend.POST).toHaveBeenCalledWith('/api/v1/employees/{employeeId}/reset-password', {
      params: { path: { employeeId: 'e-31' } },
      body: {},
    });
    const done = await screen.findByRole('dialog', { name: 'New temporary password' });
    expect(within(done).getByLabelText('Temporary password')).toHaveTextContent('moss-gate-41-reed');
    expect(within(done).getByText(/It works until/)).toBeInTheDocument();

    // The footer's Close, not the corner button with the same name.
    const closers = within(done).getAllByRole('button', { name: 'Close' });
    await user.click(closers[closers.length - 1]!);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByText('moss-gate-41-reed')).not.toBeInTheDocument();
  });

  it('can be chosen by the administrator, within the company’s rules', async () => {
    backend.POST.mockResolvedValue(reply({ expiresAt: '2026-12-06T09:00:00Z' }));
    const { user, dialog } = await openDialog();

    await user.click(within(dialog).getByRole('radio', { name: /Set it myself/ }));
    const input = await within(dialog).findByLabelText('Temporary password', { selector: 'input' });
    expect(await within(dialog).findByText(/12 to 64 characters/)).toBeInTheDocument();
    await user.type(input, 'short');
    await user.click(within(dialog).getByRole('button', { name: 'Set password' }));
    expect(within(dialog).getByText('Use at least 12 characters.')).toBeInTheDocument();
    expect(backend.POST).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, 'harbour-lantern-9');
    await user.click(within(dialog).getByRole('button', { name: 'Set password' }));
    expect(backend.POST).toHaveBeenCalledWith('/api/v1/employees/{employeeId}/reset-password', {
      params: { path: { employeeId: 'e-31' } },
      body: { temporaryPassword: 'harbour-lantern-9' },
    });
    const done = await screen.findByRole('dialog', { name: 'Temporary password set' });
    expect(within(done).getByText(/The password you chose works until/)).toBeInTheDocument();
    expect(within(done).queryByText('harbour-lantern-9')).not.toBeInTheDocument();
  });

  it('puts a guessable password back on the field', async () => {
    backend.POST.mockResolvedValue(
      problem(400, 'VALIDATION_FAILED', [{ field: 'temporaryPassword', code: 'INVALID' }]),
    );
    const { user, dialog } = await openDialog();

    await user.click(within(dialog).getByRole('radio', { name: /Set it myself/ }));
    await user.type(
      within(dialog).getByLabelText('Temporary password', { selector: 'input' }),
      'password12345',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Set password' }));
    expect(await within(dialog).findByText(/This password is too easy to guess/)).toBeInTheDocument();
  });

  it('says when too many were asked for', async () => {
    backend.POST.mockResolvedValue(problem(429, 'RATE_LIMITED'));
    const { user, dialog } = await openDialog();

    await user.click(within(dialog).getByRole('button', { name: 'Generate password' }));
    expect(
      await within(dialog).findByText(
        'Too many new passwords for this account in a short time. Try again later.',
      ),
    ).toBeInTheDocument();
  });
});

describe('adding an employee', () => {
  const created = {
    employee: {
      ...employee,
      account: { ...employee.account!, setupState: 'TEMPORARY_PASSWORD', invitation: undefined },
    },
    temporaryPasswordExpiresAt: '2026-12-06T09:00:00Z',
  };

  beforeEach(() => {
    backend.GET.mockImplementation(async (path: string) => {
      if (path === '/api/v1/teams')
        return reply({ items: [], page: 0, size: 100, totalItems: 0, totalPages: 0 });
      if (path === '/api/v1/work-schedules') return reply([]);
      if (path === '/api/v1/roles') return reply([]);
      return reply(created.employee);
    });
  });

  async function fillIn(user: ReturnType<typeof userEvent.setup>, email = '') {
    await user.type(screen.getByLabelText('First name'), 'Ilir');
    await user.type(screen.getByLabelText('Last name'), 'Berisha');
    await user.type(screen.getByLabelText('Employee number'), 'FG-2050');
    if (email) await user.type(screen.getByRole('textbox', { name: /^Email/ }), email);
  }

  it('recommends the activation link once there is an email address', async () => {
    const user = userEvent.setup();
    renderWith(<AddEmployee />);

    const invite = screen.getByRole('radio', { name: /Email an activation link/ });
    expect(invite).toBeDisabled();
    expect(screen.getByText('Needs an email address.')).toBeInTheDocument();

    await fillIn(user, 'ilir.berisha@example.com');
    expect(invite).toBeEnabled();
    expect(invite).toBeChecked();
    expect(screen.getByRole('button', { name: 'Add and send invitation' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Set it myself/ })).not.toBeInTheDocument();
  });

  it('words the next steps for the employee until a first name is typed', async () => {
    const user = userEvent.setup();
    renderWith(<AddEmployee />);
    expect(screen.getByText('Hand it over to the employee in person.')).toBeInTheDocument();
    await fillIn(user);
    expect(screen.getByText('Hand it over to Ilir in person.')).toBeInTheDocument();
  });

  it('sends the administrator’s own temporary password as typed', async () => {
    backend.POST.mockResolvedValue(reply(created));
    const user = userEvent.setup();
    renderWith(<AddEmployee />);

    await fillIn(user);
    await user.click(screen.getByRole('radio', { name: /Set it myself/ }));
    const input = screen.getByLabelText('Temporary password', { selector: 'input' });
    await user.type(input, 'short');
    await user.click(screen.getByRole('button', { name: 'Add employee' }));
    expect(await screen.findByText('Use at least 12 characters.')).toBeInTheDocument();
    expect(backend.POST).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, ' harbour-lantern-9');
    await user.click(screen.getByRole('button', { name: 'Add employee' }));
    await waitFor(() =>
      expect(backend.POST).toHaveBeenCalledWith('/api/v1/employees', {
        body: expect.objectContaining({
          onboarding: 'ONE_TIME_PASSWORD',
          temporaryPassword: ' harbour-lantern-9',
        }),
      }),
    );
    expect(await screen.findByRole('heading', { name: 'Ilir Berisha was added' })).toBeInTheDocument();
    expect(screen.getByText('Hand over the temporary password you set.')).toBeInTheDocument();
    expect(screen.queryByText(' harbour-lantern-9')).not.toBeInTheDocument();
  });

  it('leaves a generated password to the backend', async () => {
    backend.POST.mockResolvedValue(reply({ ...created, oneTimePassword: 'moss-gate-41-reed' }));
    const user = userEvent.setup();
    renderWith(<AddEmployee />);

    await fillIn(user);
    await user.click(screen.getByRole('button', { name: 'Add employee' }));
    await waitFor(() => expect(backend.POST).toHaveBeenCalled());
    const [, init] = backend.POST.mock.calls[0] as [string, { body: Record<string, unknown> }];
    expect(init.body).not.toHaveProperty('temporaryPassword');
    expect(await screen.findByLabelText('Temporary password')).toHaveTextContent('moss-gate-41-reed');
  });

  it('puts a taken employee number or email on its field', async () => {
    backend.POST.mockResolvedValue(
      problem(409, 'CONFLICT', [
        { field: 'employeeNumber', code: 'NOT_ALLOWED' },
        { field: 'email', code: 'NOT_ALLOWED' },
      ]),
    );
    const user = userEvent.setup();
    renderWith(<AddEmployee />);

    await fillIn(user, 'ilir.berisha@example.com');
    await user.click(screen.getByRole('button', { name: 'Add and send invitation' }));
    expect(await screen.findByText('This employee number is already in use.')).toBeInTheDocument();
    expect(screen.getByText('This email address is already in use.')).toBeInTheDocument();
    expect(screen.queryByText('The employee was not added')).not.toBeInTheDocument();
  });
});
