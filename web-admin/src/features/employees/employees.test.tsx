import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render';
import type { Employee, EmployeeCreated, Invitation } from './api';
import { EmployeeCreatedView } from './EmployeeCreatedView';
import { employeeStatus } from './profile/EmployeeProfile';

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

function problem(status: number, code: string) {
  return {
    data: undefined,
    error: { type: 'about:blank', title: code, status, code, reference: 'ref-1' },
    response: new Response(null, { status }),
  };
}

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
  team: { id: 't-4', name: 'Crew 4' },
  createdAt: '2026-12-04T09:00:00Z',
  updatedAt: '2026-12-04T09:00:00Z',
  version: 0,
};

const invitation: Invitation = {
  status: 'PENDING',
  sentTo: 'ilir.berisha@example.com',
  sentAt: '2026-12-04T09:00:05Z',
  expiresAt: '2026-12-11T09:00:05Z',
  delivered: true,
  deliveryStatus: 'SENT',
  deliveryUpdatedAt: '2026-12-04T09:00:07Z',
};

const account = {
  userId: 'u-31',
  status: 'ACTIVE',
  mfaEnabled: false,
  mustChangePassword: true,
  setupState: 'INVITATION_PENDING',
} as const;

/** The employee as the backend reads it back, with the given invitation. */
const withInvitation = (next: Invitation): Employee => ({
  ...employee,
  account: { ...account, invitation: next },
});

function renderCreated(created: EmployeeCreated) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <EmployeeCreatedView created={created} onAddAnother={vi.fn()} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  backend.GET.mockReset();
  backend.POST.mockReset();
  toasts.success.mockReset();
});

describe('the status next to an employee’s name', () => {
  it('is invited while the activation link waits, whatever else the account says', () => {
    expect(employeeStatus({ active: true, account: { ...account, invitation } })).toBe('INVITED');
    expect(
      employeeStatus({ active: true, account: { ...account, setupState: 'INVITATION_EXPIRED', invitation } }),
    ).toBe('ACTIVE');
    expect(employeeStatus({ active: true, account: { ...account, setupState: 'ACTIVE' } })).toBe('ACTIVE');
  });

  it('is inactive once deactivated', () => {
    expect(employeeStatus({ active: false, account: { ...account, invitation } })).toBe('INACTIVE');
  });
});

describe('after adding an employee', () => {
  it('reports the sent welcome email and can send it again', async () => {
    backend.GET.mockResolvedValue(reply(withInvitation(invitation)));
    const resent = { ...invitation, sentAt: '2026-12-04T10:00:00Z', deliveryStatus: 'PENDING' as const };
    backend.POST.mockResolvedValue(reply(resent));
    const user = userEvent.setup();
    renderCreated({ employee, invitation });

    expect(screen.getByRole('heading', { name: 'Ilir Berisha was added' })).toBeInTheDocument();
    expect(screen.getByText('Welcome email sent')).toBeInTheDocument();
    expect(screen.getByText(/To ilir\.berisha@example\.com/)).toBeInTheDocument();
    expect(screen.queryByText('Temporary password')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Resend invitation' }));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith('Invitation sent again to ilir.berisha@example.com.'),
    );
    expect(backend.POST).toHaveBeenCalledWith('/api/v1/employees/{employeeId}/invitation', {
      params: { path: { employeeId: 'e-31' } },
      body: { delivery: 'EMAIL' },
    });
    // The resend is newer than the employee read before it, so it is what the page shows now.
    expect(await screen.findByText('Sending the welcome email…')).toBeInTheDocument();
  });

  it('follows the welcome email while the server is still sending it', async () => {
    backend.GET.mockResolvedValue(reply(withInvitation(invitation)));
    renderCreated({ employee, invitation: { ...invitation, deliveryStatus: 'PENDING', delivered: false } });

    expect(screen.getByText('Sending the welcome email…')).toBeInTheDocument();
    expect(screen.getByText('The welcome email is on its way.')).toBeInTheDocument();
    expect(await screen.findByText('Welcome email sent')).toBeInTheDocument();
    expect(backend.GET).toHaveBeenCalledWith('/api/v1/employees/{employeeId}', expect.anything());
  });

  it('says when the welcome email could not be sent and offers a resend and a link', async () => {
    const failed = { ...invitation, deliveryStatus: 'FAILED' as const, delivered: false };
    backend.GET.mockResolvedValue(reply(withInvitation(failed)));
    renderCreated({ employee, invitation: failed });

    expect(await screen.findByRole('alert')).toHaveTextContent(/The mail server didn't accept it/);
    expect(
      screen.getByText("The welcome email couldn't be sent. Resend it or copy the activation link."),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resend invitation' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy activation link' })).toBeInTheDocument();
  });

  it('says when email is not set up on the server', async () => {
    const notSent = { ...invitation, deliveryStatus: 'NOT_SENT' as const, delivered: false };
    backend.GET.mockResolvedValue(reply(withInvitation(notSent)));
    renderCreated({ employee, invitation: notSent });

    expect(await screen.findAllByText("Email isn't set up on the server")).not.toHaveLength(0);
    expect(screen.getByText(/Nothing was emailed/)).toBeInTheDocument();
  });

  it('shows a generated temporary password once, with copy and when it stops working', async () => {
    backend.GET.mockResolvedValue(
      reply({ ...employee, email: undefined, account: { ...account, setupState: 'TEMPORARY_PASSWORD' } }),
    );
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    renderCreated({
      employee: { ...employee, email: undefined },
      oneTimePassword: 'tide-lamp-92-fern',
      temporaryPasswordExpiresAt: '2026-12-07T09:00:00Z',
    });

    expect(screen.getByText('Hand over the password')).toBeInTheDocument();
    expect(screen.getByText(/It works until 7 Dec 2026/)).toBeInTheDocument();
    expect(screen.getByLabelText('Temporary password')).toHaveTextContent('tide-lamp-92-fern');
    expect(screen.queryByRole('button', { name: 'Resend invitation' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy activation link' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith('tide-lamp-92-fern');
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  it('says the own temporary password is to be handed over, without showing it', () => {
    backend.GET.mockResolvedValue(reply(employee));
    renderCreated({ employee, temporaryPasswordExpiresAt: '2026-12-07T09:00:00Z' });

    expect(screen.getByText('Hand over the temporary password you set.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Temporary password')).not.toBeInTheDocument();
  });

  it('creates an activation link on request and forgets it once closed', async () => {
    backend.GET.mockResolvedValue(reply(withInvitation(invitation)));
    const url = 'http://localhost:3100/invitation#token=abc123';
    backend.POST.mockResolvedValue(
      reply({ ...invitation, deliveryStatus: 'MANUAL', sentAt: '2026-12-04T11:00:00Z', activationUrl: url }),
    );
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    renderCreated({ employee, invitation });

    await user.click(screen.getByRole('button', { name: 'Copy activation link' }));
    const confirm = await screen.findByRole('dialog', {
      name: 'Create an activation link for Ilir Berisha?',
    });
    expect(within(confirm).getByText('Any earlier activation link stops working.')).toBeInTheDocument();
    await user.click(within(confirm).getByRole('button', { name: 'Create link' }));

    expect(backend.POST).toHaveBeenCalledWith('/api/v1/employees/{employeeId}/invitation', {
      params: { path: { employeeId: 'e-31' } },
      body: { delivery: 'LINK' },
    });
    const done = await screen.findByRole('dialog', { name: 'Activation link' });
    expect(within(done).getByLabelText('Activation link')).toHaveTextContent(url);
    await user.click(within(done).getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith(url);

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByText(url)).not.toBeInTheDocument();
  });

  it('says when too many links were asked for', async () => {
    backend.GET.mockResolvedValue(reply(withInvitation(invitation)));
    backend.POST.mockResolvedValue(problem(429, 'RATE_LIMITED'));
    const user = userEvent.setup();
    renderCreated({ employee, invitation });

    await user.click(screen.getByRole('button', { name: 'Copy activation link' }));
    const confirm = await screen.findByRole('dialog');
    await user.click(within(confirm).getByRole('button', { name: 'Create link' }));
    expect(
      await within(confirm).findByText('Too many links for this account in the last hour. Try again later.'),
    ).toBeInTheDocument();
  });
});
