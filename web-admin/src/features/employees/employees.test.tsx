import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render';
import type { Employee, EmployeeCreated } from './api';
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

const invitation = {
  status: 'PENDING' as const,
  sentTo: 'ilir.berisha@example.com',
  sentAt: '2026-12-04T09:00:05Z',
  expiresAt: '2026-12-11T09:00:05Z',
  delivered: true,
};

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
});

describe('the status next to an employee’s name', () => {
  const account = { userId: 'u-31', status: 'ACTIVE', mfaEnabled: false, mustChangePassword: true } as const;

  it('is invited until the invitation is accepted and they sign in', () => {
    expect(employeeStatus({ active: true, account: { ...account, invitation } })).toBe('INVITED');
    expect(
      employeeStatus({
        active: true,
        account: { ...account, invitation, lastLoginAt: '2026-12-05T06:00:00Z' },
      }),
    ).toBe('ACTIVE');
    expect(
      employeeStatus({
        active: true,
        account: { ...account, invitation: { ...invitation, status: 'EXPIRED' } },
      }),
    ).toBe('ACTIVE');
  });

  it('is inactive once deactivated, whatever the account says', () => {
    expect(employeeStatus({ active: false, account: { ...account, invitation } })).toBe('INACTIVE');
  });
});

describe('after adding an employee', () => {
  it('reports the emailed invitation and can send it again', async () => {
    backend.POST.mockResolvedValue(reply({ ...invitation, sentAt: '2026-12-04T10:00:00Z' }));
    const user = userEvent.setup();
    renderCreated({ employee, invitation });

    expect(screen.getByRole('heading', { name: 'Ilir Berisha was added' })).toBeInTheDocument();
    expect(screen.getByText('Invitation sent')).toBeInTheDocument();
    expect(screen.getByText(/To ilir\.berisha@example\.com/)).toBeInTheDocument();
    expect(screen.queryByText('One-time password')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Resend invitation' }));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith('Invitation sent again to ilir.berisha@example.com.'),
    );
    expect(backend.POST).toHaveBeenCalledWith('/api/v1/employees/{employeeId}/invitation', {
      params: { path: { employeeId: 'e-31' } },
    });
  });

  it('follows an invitation still on its way until the mail server has it', async () => {
    const account = {
      userId: 'u-31',
      status: 'ACTIVE',
      mfaEnabled: false,
      mustChangePassword: true,
    } as const;
    backend.GET.mockResolvedValue(reply({ ...employee, account: { ...account, invitation } }));
    renderCreated({ employee, invitation: { ...invitation, delivered: false } });

    expect(screen.getByText('Sending the invitation…')).toBeInTheDocument();
    expect(screen.queryByText('The email has not left the server yet')).not.toBeInTheDocument();
    expect(await screen.findByText('Invitation sent')).toBeInTheDocument();
    expect(backend.GET).toHaveBeenCalledWith('/api/v1/employees/{employeeId}', expect.anything());
  });

  it('shows a one-time password once, with copy, when there is no email', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    renderCreated({ employee: { ...employee, email: undefined }, oneTimePassword: 'tide-lamp-92-fern' });

    expect(screen.getByText('Hand over the password')).toBeInTheDocument();
    expect(screen.getByLabelText('One-time password')).toHaveTextContent('tide-lamp-92-fern');
    expect(screen.queryByRole('button', { name: 'Resend invitation' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith('tide-lamp-92-fern');
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });
});
