import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AlertsButton } from '@/features/shell/AlertsButton';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import { alertHref } from './alertView';
import type { Alert } from './api';
import { NotificationsLayout } from './NotificationsLayout';
import { SystemAlerts } from './SystemAlerts';

const navigation = vi.hoisted(() => ({ pathname: '/' }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => navigation.pathname,
}));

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

const expiring = alert({
  id: 'a-4',
  type: 'QUALIFICATION_EXPIRING',
  category: 'COMPLIANCE',
  params: { typeName: 'First aider', expiresOn: '2027-01-15' },
  target: { type: 'QUALIFICATION', id: 'q-1' },
});
const overdue = alert({
  id: 'a-5',
  type: 'BRIEFING_OVERDUE',
  category: 'COMPLIANCE',
  employee: undefined,
  params: { title: 'Ladder safety', dueOn: '2026-12-01', count: '4' },
  target: { type: 'BRIEFING', id: 'b-1', date: '2026-12-02' },
});
const siteIssues = alert({
  id: 'a-6',
  type: 'SITE_REPORT_ISSUES',
  category: 'COMPLIANCE',
  employee: undefined,
  params: { jobSiteName: 'Dresden Nord', date: '2026-12-04', obstructions: 'true', incidents: 'false' },
  target: { type: 'SITE_REPORT', id: 'r-1', date: '2026-12-04' },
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
        const counts: Record<string, number> = { REQUESTS: 1, ATTENDANCE: 0, COMPLIANCE: 2, SYSTEM: 1 };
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

/** Picks a category in the bell's dropdown; its options carry the unread counts ("Requests 1"). */
async function chooseCategory(panel: HTMLElement, name: RegExp) {
  await userEvent.click(within(panel).getByRole('combobox', { name: 'Notification categories' }));
  await userEvent.click(await screen.findByRole('option', { name }));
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
    expect(alertHref(expiring)).toBe('/employees/e-7/qualifications?record=q-1');
    expect(alertHref(overdue)).toBe('/safety-briefings/b-1');
    expect(alertHref(siteIssues)).toBe('/site-reports/r-1');
  });

  it('falls back to the qualifications overview when the record has no employee', () => {
    expect(alertHref({ ...expiring, employee: undefined })).toBe('/qualifications');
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
    expect(within(panel).getByRole('link', { name: 'View all notifications' })).toHaveAttribute(
      'href',
      '/notifications/alerts',
    );

    await userEvent.click(within(panel).getByRole('combobox', { name: 'Notification categories' }));
    expect(await screen.findByRole('option', { name: 'Requests 1' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Compliance 2' })).toBeInTheDocument();
    // No counter for a category without unread alerts.
    expect(screen.getByRole('option', { name: 'Attendance' })).toBeInTheDocument();
  });

  it('words the compliance alerts under their own category', async () => {
    answerAlerts({ items: [leave, expiring, overdue, siteIssues] });
    renderBell();
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 2 unread' }));
    const panel = await screen.findByRole('dialog', { name: 'Notifications' });
    await chooseCategory(panel, /Compliance/);

    expect(
      await within(panel).findByRole('link', { name: /Qualification expiring: Besnik Hoxha/ }),
    ).toHaveTextContent('First aider · expires Fri 15 Jan');
    expect(within(panel).getByRole('link', { name: /Safety briefing overdue/ })).toHaveTextContent(
      "Ladder safety · due Tue 1 Dec · 4 people haven't confirmed",
    );
    expect(within(panel).getByRole('link', { name: /Problems in a site report/ })).toHaveTextContent(
      'Dresden Nord · Fri 4 Dec · obstruction',
    );
    expect(within(panel).queryByRole('link', { name: /Leave request/ })).not.toBeInTheDocument();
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
    await chooseCategory(panel, /Requests/);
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

describe('Notifications · System alerts', () => {
  const publisher: Access = {
    ...reviewer,
    permissions: [...reviewer.permissions, { code: 'announcements.publish', scope: 'ALL' }],
  };

  function renderSection(user: Access, pathname = '/notifications/alerts') {
    navigation.pathname = pathname;
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return renderWithProviders(
      <QueryClientProvider client={queryClient}>
        <AccessProvider access={user}>
          <NotificationsLayout>
            {pathname === '/notifications/alerts' ? <SystemAlerts /> : <p>Compose</p>}
          </NotificationsLayout>
        </AccessProvider>
      </QueryClientProvider>,
    );
  }

  it('sits under the section header, next to Announcements, with a way to write one', async () => {
    answerAlerts();
    renderSection(publisher);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Notifications & Announcements' }),
    ).toBeInTheDocument();
    const tabs = screen.getByRole('navigation', { name: 'Notification sections' });
    expect(within(tabs).getByRole('link', { name: 'Announcements' })).toHaveAttribute(
      'href',
      '/notifications',
    );
    const alertsTab = await within(tabs).findByRole('link', { name: 'System alerts 2' });
    expect(alertsTab).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'New announcement' })).toHaveAttribute(
      'href',
      '/notifications/new',
    );
  });

  it('lists every alert with its way on, the unread counts per category and pages', async () => {
    answerAlerts();
    renderSection(publisher);
    const leaveRow = await screen.findByRole('link', { name: /Leave request from Besnik Hoxha/ });
    expect(leaveRow).toHaveTextContent('Review');
    expect(screen.getByRole('link', { name: /Missing clock-out: Dragan Ilić/ })).toHaveTextContent('Open');
    expect(screen.getByRole('radio', { name: 'Requests 1' })).toBeInTheDocument();
    expect(screen.getByText(/1–3 of 3 notifications/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: /Attendance/ }));
    await waitFor(() =>
      expect(backend.GET).toHaveBeenLastCalledWith(
        '/api/v1/alerts',
        expect.objectContaining({ params: { query: { category: 'ATTENDANCE', page: 0, size: 20 } } }),
      ),
    );
    expect(await screen.findByRole('link', { name: /Missing clock-out/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Leave request/ })).not.toBeInTheDocument();
  });

  it('is only the alert list for a role that cannot publish announcements', async () => {
    answerAlerts();
    renderSection(reviewer);
    expect(screen.getByRole('heading', { level: 1, name: 'Notifications' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Notification sections' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New announcement' })).not.toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Leave request from Besnik Hoxha/ })).toBeInTheDocument();
  });

  it('leaves the announcement pages their own header', () => {
    answerAlerts();
    renderSection(publisher, '/notifications/new');
    expect(screen.getByText('Compose')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });
});
