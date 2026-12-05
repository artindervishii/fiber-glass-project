import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { startOfDayInstant } from '@/components/date/dates';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import type { AuditEvent } from './api';
import { actionTone, changeOf, otherDetails, recordHref } from './auditView';
import { AuditLog } from './AuditLog';

const navigation = vi.hoisted(() => ({
  replace: vi.fn(),
  params: new URLSearchParams(),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: navigation.replace }),
  usePathname: () => '/audit-log',
  useSearchParams: () => navigation.params,
}));

/** Backend calls through the typed client. */
const backend = vi.hoisted(() => ({ GET: vi.fn() }));
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  api: backend,
}));

function reply(data: unknown, status = 200) {
  return { data, error: undefined, response: new Response(null, { status }) };
}

function page<T>(items: T[]) {
  return { items, page: 0, size: 20, totalItems: items.length, totalPages: 1 };
}

const corrected: AuditEvent = {
  id: 'a-1',
  occurredAt: '2026-12-01T10:54:49Z',
  action: 'ATTENDANCE_CORRECTED',
  entityType: 'WORK_SESSION',
  entityId: 'w-1',
  actorUserId: 'u-2',
  actorName: 'Markus Vogel',
  subjectEmployeeId: 'e-7',
  subject: { id: 'e-7', displayName: 'Lena Schulz', employeeNumber: 'FG-2042' },
  requestId: '3cc4d8713b8f4b4c',
  details: {
    after: { endAt: '2026-11-30T15:20:00Z', startAt: '2026-11-30T06:00:00Z', breakMinutes: 30 },
    before: { endAt: '2026-11-30T15:00:00Z', startAt: '2026-11-30T06:00:00Z', breakMinutes: 30 },
    correctionId: 'c-1',
  },
};

const approved: AuditEvent = {
  id: 'a-2',
  occurredAt: '2026-11-30T09:00:00Z',
  action: 'LEAVE_REQUEST_APPROVED',
  entityType: 'LEAVE_REQUEST',
  entityId: 'l-4',
  subjectEmployeeId: 'e-3',
  subject: { id: 'e-3', displayName: 'Arben Krasniqi', employeeNumber: 'FG-1042' },
  details: { requestNumber: 'L-2026-0004', type: 'ANNUAL', workingDays: 5 },
};

function access(permissions: Access['permissions']): Access {
  return { userId: 'u-1', employeeId: 'e-1', roles: ['ADMIN'], canUseDashboard: true, permissions };
}

function renderAs(user: Access, ui: ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <AccessProvider access={user}>{ui}</AccessProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  backend.GET.mockReset();
  navigation.replace.mockReset();
  navigation.params = new URLSearchParams();
});

describe('audit entries', () => {
  it('reads the change an entry recorded, field by field in reading order', () => {
    expect(changeOf(corrected.details)).toEqual([
      { field: 'startAt', before: '2026-11-30T06:00:00Z', after: '2026-11-30T06:00:00Z', changed: false },
      { field: 'endAt', before: '2026-11-30T15:00:00Z', after: '2026-11-30T15:20:00Z', changed: true },
      { field: 'breakMinutes', before: 30, after: 30, changed: false },
    ]);
    expect(otherDetails(corrected.details)).toEqual([['correctionId', 'c-1']]);
    expect(changeOf(approved.details)).toBeUndefined();
    expect(otherDetails(approved.details)).toHaveLength(3);
  });

  it('colours actions by kind and links to the record', () => {
    expect(actionTone('LEAVE_REQUEST_APPROVED')).toBe('success');
    expect(actionTone('DOCUMENT_VIEWED')).toBe('danger');
    expect(actionTone('EMPLOYEE_DEACTIVATED')).toBe('danger');
    expect(actionTone('LEAVE_BALANCE_ADJUSTED')).toBe('warning');
    expect(actionTone('EMPLOYEE_CREATED')).toBe('info');
    expect(actionTone('REPORT_EXPORTED')).toBe('neutral');
    expect(recordHref(approved)).toBe('/leave/l-4');
    expect(recordHref({ entityType: 'COMPANY_SETTINGS' })).toBe('/settings/company');
    expect(recordHref({ entityType: 'WORK_SESSION', entityId: 'w-1', subjectEmployeeId: 'e-7' })).toBe(
      '/employees/e-7',
    );
  });

  it('links qualifications, briefings and site reports as the backend records them', () => {
    // QUALIFICATION_CREATED / _DELETED carry the record and its employee; QUALIFICATIONS_EXPORTED neither.
    expect(recordHref({ entityType: 'QUALIFICATION', entityId: 'q-1', subjectEmployeeId: 'e-7' })).toBe(
      '/employees/e-7/qualifications?record=q-1',
    );
    expect(recordHref({ entityType: 'QUALIFICATION', entityId: 'q-1' })).toBe('/qualifications');
    expect(recordHref({ entityType: 'QUALIFICATION' })).toBe('/qualifications');
    expect(recordHref({ entityType: 'QUALIFICATION_TYPE', entityId: 't-1' })).toBe('/qualifications/types');
    // BRIEFING_CONFIRMED names the employee who confirmed; the link is still the briefing.
    expect(recordHref({ entityType: 'BRIEFING', entityId: 'b-1', subjectEmployeeId: 'e-7' })).toBe(
      '/safety-briefings/b-1',
    );
    // The uploaded attachment's id is not a briefing's: no link.
    expect(recordHref({ entityType: 'BRIEFING_ATTACHMENT', entityId: 'f-1' })).toBeUndefined();
    expect(recordHref({ entityType: 'SITE_REPORT', entityId: 'r-1' })).toBe('/site-reports/r-1');
  });

  it('turns a calendar day into the instant it starts in a time zone', () => {
    expect(startOfDayInstant('2026-11-27', 'Europe/Berlin')).toBe('2026-11-26T23:00:00.000Z');
    expect(startOfDayInstant('2026-07-01', 'Europe/Berlin')).toBe('2026-06-30T22:00:00.000Z');
    expect(startOfDayInstant('2026-03-29', 'Europe/Berlin')).toBe('2026-03-28T23:00:00.000Z');
    expect(startOfDayInstant('2026-11-27', 'UTC')).toBe('2026-11-27T00:00:00.000Z');
  });
});

describe('Audit Log', () => {
  it('explains that the role has no audit permission', () => {
    renderAs(access([{ code: 'employees.read', scope: 'TEAM' }]), <AuditLog />);
    expect(screen.getByRole('heading', { name: 'You do not have access to Audit Log' })).toBeInTheDocument();
    expect(backend.GET).not.toHaveBeenCalled();
  });

  it('lists entries with who did what to which record, and the values before and after', async () => {
    backend.GET.mockResolvedValue(reply(page([corrected, approved])));
    renderAs(access([{ code: 'audit.read' }]), <AuditLog />);

    const row = (await screen.findByText('Working hours corrected')).closest('tr')!;
    expect(within(row).getByText('Markus Vogel')).toBeInTheDocument();
    expect(within(row).getByText('Lena Schulz')).toBeInTheDocument();
    expect(within(row).getByText('Work session')).toBeInTheDocument();
    expect(within(row).getByText('30 Nov 2026, 16:00')).toBeInTheDocument();
    expect(within(row).getByText('30 Nov 2026, 16:20')).toBeInTheDocument();

    const leave = screen.getByText('Leave request approved').closest('tr')!;
    expect(within(leave).getByText('System')).toBeInTheDocument();
    expect(within(leave).getByText('Leave request L-2026-0004')).toBeInTheDocument();
    expect(screen.getByText(/1–2 of 2 entries/)).toBeInTheDocument();
  });

  it('asks the backend for one record type, from the first page', async () => {
    backend.GET.mockResolvedValue(reply(page([corrected])));
    const user = userEvent.setup();
    renderAs(access([{ code: 'audit.read' }]), <AuditLog />);
    await screen.findByText('Working hours corrected');

    await user.click(screen.getByRole('combobox', { name: 'Record type' }));
    await user.click(screen.getByRole('option', { name: 'Leave request' }));
    await waitFor(() =>
      expect(backend.GET).toHaveBeenLastCalledWith(
        '/api/v1/audit-events',
        expect.objectContaining({
          params: { query: expect.objectContaining({ entityType: 'LEAVE_REQUEST', page: 0 }) },
        }),
      ),
    );
  });

  it('filters by the account of the employee who acted', async () => {
    backend.GET.mockImplementation(async (path: string) => {
      if (path === '/api/v1/employees') {
        return reply(
          page([{ id: 'e-9', displayName: 'Markus Vogel', employeeNumber: 'FG-1001', active: true }]),
        );
      }
      if (path === '/api/v1/employees/{employeeId}') return reply({ id: 'e-9', account: { userId: 'u-9' } });
      return reply(page([corrected]));
    });
    const user = userEvent.setup();
    renderAs(access([{ code: 'audit.read' }]), <AuditLog />);
    await screen.findByText('Working hours corrected');

    await user.click(screen.getByRole('button', { name: 'Performed by' }));
    await user.type(screen.getByPlaceholderText('Name or employee ID'), 'Vogel');
    await user.click(await screen.findByRole('button', { name: /Markus Vogel/ }));
    await waitFor(() =>
      expect(backend.GET).toHaveBeenLastCalledWith(
        '/api/v1/audit-events',
        expect.objectContaining({ params: { query: expect.objectContaining({ actorUserId: 'u-9' }) } }),
      ),
    );
  });

  it('opens an entry from the list and from a link, with its change and related entries', async () => {
    backend.GET.mockImplementation(
      async (path: string, init: { params: { query?: { entityId?: string } } }) => {
        if (path === '/api/v1/audit-events/{auditEventId}') return reply(corrected);
        if (init.params.query?.entityId === 'w-1') {
          return reply(page([corrected, { ...corrected, id: 'a-0', occurredAt: '2026-12-01T10:49:00Z' }]));
        }
        return reply(page([corrected, approved]));
      },
    );
    const user = userEvent.setup();
    const view = renderAs(access([{ code: 'audit.read' }]), <AuditLog />);

    await user.click(await screen.findByText('Working hours corrected'));
    expect(navigation.replace).toHaveBeenCalledWith('/audit-log?entry=a-1', { scroll: false });

    navigation.params = new URLSearchParams('entry=a-1');
    view.rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <AccessProvider access={access([{ code: 'audit.read' }])}>
          <AuditLog />
        </AccessProvider>
      </QueryClientProvider>,
    );
    const drawer = await screen.findByRole('dialog', { name: 'Audit entry' });
    const change = within(drawer).getByRole('table');
    expect(within(change).getByRole('rowheader', { name: 'End' }).closest('tr')).toHaveTextContent(
      'End30 Nov 2026, 16:0030 Nov 2026, 16:20',
    );
    expect(within(drawer).getByRole('link', { name: 'Lena Schulz' })).toHaveAttribute(
      'href',
      '/employees/e-7',
    );
    expect(within(drawer).getByText('Correction')).toBeInTheDocument();
    expect(await within(drawer).findByText('Working hours corrected · Markus Vogel')).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: 'Open record' })).toHaveAttribute(
      'href',
      '/employees/e-7',
    );
  });
});
