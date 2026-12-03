import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AlertsButton } from '@/features/shell/AlertsButton';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import { alertHref } from './alertView';
import type { Alert } from './api';

/** Backend calls through the typed client, answered from the alerts below. */
const backend = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }));
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  api: backend,
}));

const employee = { id: 'e-7', displayName: 'Besnik Hoxha', employeeNumber: 'FG-1007' };

function alert(overrides: Partial<Alert>): Alert {
  return {
    id: 'a-1',
    type: 'LEAVE_REQUEST_SUBMITTED',
    category: 'REQUESTS',
    employee,
    params: {},
    target: { type: 'LEAVE_REQUEST', id: 'l-1' },
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

const leave = alert({
  params: { leaveType: 'ANNUAL', startDate: '2026-12-21', endDate: '2026-12-31', workingDays: '7' },
});
const clockOut = alert({
  id: 'a-2',
  type: 'MISSED_CLOCK_OUT',
  category: 'ATTENDANCE',
  employee: { id: 'e-9', displayName: 'Dragan Ilić', employeeNumber: 'FG-1009' },
  params: { date: '2026-11-26' },
  target: { type: 'EMPLOYEE_DAY', date: '2026-11-26' },
  readAt: '2026-11-27T08:00:00Z',
  resolvedAt: '2026-11-27T09:00:00Z',
});
const exportReady = alert({
  id: 'a-3',
  type: 'REPORT_EXPORT_READY',
  category: 'SYSTEM',
  employee: undefined,
  params: { report: 'SOMETHING_NEW' },
  target: { type: 'REPORT_EXPORT', id: 'x-1' },
});

function page(items: Alert[], totalItems = items.length) {
  return { items, page: 0, size: items.length, totalItems, totalPages: 1 };
}

function reply(data: unknown, status = 200) {
  return { data, error: undefined, response: new Response(null, { status }) };
}

function answerAlerts({ unread = 2, items = [leave, clockOut, exportReady] } = {}) {
  backend.GET.mockImplementation(
    async (path: string, init: { params?: { query?: Record<string, unknown> } } = {}) => {
      if (path === '/api/v1/alerts/unread-count') return reply({ count: unread });
      const query = init.params?.query ?? {};
      if (query.unreadOnly) {
        const counts: Record<string, number> = { REQUESTS: 1, ATTENDANCE: 0, SYSTEM: 1 };
        return reply(page([], counts[String(query.category)] ?? 0));
      }
      return reply(page(items.filter((a) => !query.category || a.category === query.category)));
    },
  );
  backend.POST.mockResolvedValue(reply(undefined, 204));
}

const reviewer: Access = {
  userId: 'u-1',
  employeeId: 'e-1',
  roles: ['EMPLOYEE', 'ADMIN'],
  canUseDashboard: true,
  permissions: [{ code: 'leave.approve', scope: 'ALL' }],
};

function renderBell() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <AccessProvider access={reviewer}>
        <AlertsButton />
      </AccessProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  backend.GET.mockReset();
  backend.POST.mockReset();
});

describe('where an alert leads', () => {
  it('opens the record the alert is about', () => {
    expect(alertHref(leave)).toBe('/leave/l-1');
    expect(alertHref(alert({ target: { type: 'TIME_CORRECTION', id: 'c-1' } }))).toBe(
      '/time-corrections/c-1',
    );
    expect(alertHref(alert({ target: { type: 'ATTENDANCE_EVENT', id: 'ev-1' } }))).toBe(
      '/attendance?event=ev-1',
    );
    expect(alertHref(clockOut)).toBe('/working-hours/e-9?date=2026-11-26');
    expect(alertHref(exportReady)).toBe('/reports/exports');
  });

  it('has no link when the backend sent too little', () => {
    expect(alertHref(alert({ target: { type: 'LEAVE_REQUEST' } }))).toBeUndefined();
    expect(
      alertHref(alert({ employee: undefined, target: { type: 'EMPLOYEE_WEEK', date: '2026-11-23' } })),
    ).toBeUndefined();
  });
});

describe('notification center', () => {
  it('shows the unread count on the bell', async () => {
    answerAlerts({ unread: 3 });
    renderBell();
    expect(await screen.findByRole('button', { name: 'Notifications, 3 unread' })).toBeInTheDocument();
  });

  it('lists the alerts in words, with the unread ones marked and the counts per category', async () => {
    answerAlerts();
    renderBell();
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 2 unread' }));
    const panel = await screen.findByRole('dialog', { name: 'Notifications' });

    const leaveRow = await within(panel).findByRole('link', { name: /Leave request from Besnik Hoxha/ });
    expect(leaveRow).toHaveAttribute('href', '/leave/l-1');
    expect(leaveRow).toHaveTextContent(/Annual leave · .*21.*31.* · 7 working days/);
    expect(leaveRow).toHaveTextContent('Unread');

    const clockOutRow = within(panel).getByRole('link', { name: /Missing clock-out: Dragan Ilić/ });
    expect(clockOutRow).toHaveTextContent(/Thu 26 Nov · no clock-out recorded/);
    expect(clockOutRow).toHaveTextContent('Dealt with');
    expect(clockOutRow).not.toHaveTextContent('Unread');

    expect(within(panel).getByRole('link', { name: /Export finished/ })).toHaveTextContent(
      'Report · ready in the export history',
    );
    expect(within(panel).getByRole('tab', { name: /Requests 1/ })).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'View all notifications' })).toHaveAttribute(
      'href',
      '/notifications/alerts',
    );
  });

  it('marks an alert as read when it is opened and closes the panel', async () => {
    answerAlerts();
    renderBell();
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 2 unread' }));
    const row = await screen.findByRole('link', { name: /Leave request from Besnik Hoxha/ });
    row.addEventListener('click', (event) => event.preventDefault());
    await userEvent.click(row);
    expect(backend.POST).toHaveBeenCalledWith('/api/v1/alerts/{alertId}/read', {
      params: { path: { alertId: 'a-1' } },
    });
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Notifications' })).not.toBeInTheDocument(),
    );
  });

  it('marks all alerts of the open category as read', async () => {
    answerAlerts();
    renderBell();
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 2 unread' }));
    const panel = await screen.findByRole('dialog', { name: 'Notifications' });
    await userEvent.click(within(panel).getByRole('tab', { name: /Requests/ }));
    await within(panel).findByRole('link', { name: /Leave request/ });
    expect(within(panel).queryByRole('link', { name: /Missing clock-out/ })).not.toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: 'Mark all as read' }));
    expect(backend.POST).toHaveBeenCalledWith('/api/v1/alerts/read-all', {
      params: { query: { category: 'REQUESTS' } },
    });
  });

  it('says when there is nothing to read', async () => {
    answerAlerts({ unread: 0, items: [] });
    renderBell();
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications' }));
    expect(await screen.findByText("You're all caught up")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark all as read' })).toBeDisabled();
  });
});
