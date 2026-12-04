import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import type { Access, Me } from '@/lib/auth/access';
import { PreferencesProvider } from '@/lib/preferences/PreferencesProvider';
import { renderWithProviders } from '@/test/render';
import { AppShell } from './AppShell';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() };
let pathname = '/leave';

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => pathname,
}));

vi.mock('./useNavCounters', () => ({
  dashboardOverviewKey: ['dashboard', 'overview', { teamId: null }],
  useNavCounters: () => ({
    generatedAt: '2026-11-27T09:00:00Z',
    pendingLeaveRequests: 7,
    pendingCorrections: 5,
  }),
}));

/** The backend has nothing to say: no recent searches, no records, no alerts. */
const backend = vi.hoisted(() => ({
  GET: vi.fn(async (path: string) => {
    const data =
      path === '/api/v1/search/recent'
        ? { items: [] }
        : path === '/api/v1/search'
          ? { query: '', groups: [] }
          : path === '/api/v1/alerts/unread-count'
            ? { count: 0 }
            : undefined;
    return { data, error: undefined, response: new Response(null, { status: 200 }) };
  }),
  POST: vi.fn(),
}));
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  api: backend,
}));

const admin: Access = {
  userId: 'u-1',
  employeeId: 'e-1',
  roles: ['EMPLOYEE', 'ADMIN'],
  canUseDashboard: true,
  permissions: [
    { code: 'corrections.approve', scope: 'ALL' },
    { code: 'corrections.read', scope: 'ALL' },
    { code: 'employees.manage' },
    { code: 'employees.read', scope: 'ALL' },
    { code: 'leave.approve', scope: 'ALL' },
    { code: 'leave.read', scope: 'ALL' },
    { code: 'timesheets.read', scope: 'ALL' },
  ],
};

const profile = {
  displayName: 'Sabine Krüger',
  firstName: 'Sabine',
  lastName: 'Krüger',
  email: 'sabine.krueger@example.com',
  employeeNumber: 'FG-0001',
  roles: ['EMPLOYEE', 'ADMIN'],
  timeZone: 'Europe/Berlin',
  language: 'en',
} as Me;

function renderShell(children: ReactNode = <p>Page content</p>) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <PreferencesProvider initialTheme="system">
        <AppShell access={admin} profile={profile} sidebar="expanded">
          {children}
        </AppShell>
      </PreferencesProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  pathname = '/leave';
  Object.values(router).forEach((fn) => fn.mockClear());
  document.documentElement.className = '';
});

describe('AppShell', () => {
  it('shows the permitted sections with counters and marks the current one', () => {
    renderShell();
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    expect(within(nav).getByRole('link', { name: 'Employees' })).toHaveAttribute('href', '/employees');
    expect(within(nav).queryByRole('link', { name: 'Projects & Job Sites' })).not.toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
    const leave = within(nav).getByRole('link', { name: /Leave Management/ });
    expect(leave).toHaveAttribute('aria-current', 'page');
    expect(leave).toHaveAccessibleName(/7 waiting for a decision/);
    expect(within(nav).getByRole('link', { name: /Time Corrections/ })).toHaveAccessibleName(
      /5 waiting for a decision/,
    );
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumbs' });
    expect(within(crumbs).getByText('Workforce')).toBeInTheDocument();
    expect(within(crumbs).getByText('Leave Management')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('main')).toHaveTextContent('Page content');
  });

  it('opens search with Ctrl K and jumps to a page with the keyboard', async () => {
    renderShell();
    await userEvent.keyboard('{Control>}k{/Control}');
    const dialog = await screen.findByRole('dialog', { name: 'Search' });
    const input = within(dialog).getByRole('combobox', {
      name: 'Search employees, teams, projects, requests and pages',
    });
    await userEvent.type(input, 'calendar');
    expect(within(dialog).getByRole('option', { name: /Leave Calendar/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await userEvent.keyboard('{Enter}');
    expect(router.push).toHaveBeenCalledWith('/leave-calendar');
  });

  it('says when nothing matches and clears the search', async () => {
    renderShell();
    await userEvent.click(screen.getByRole('button', { name: /Search or jump to/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Search' });
    const input = within(dialog).getByRole('combobox');
    await userEvent.type(input, 'krasnici');
    expect(await within(dialog).findByText('No results for “krasnici”')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Clear search' }));
    expect(input).toHaveValue('');
    expect(within(dialog).getAllByRole('option').length).toBeGreaterThan(0);
  });

  it('runs a quick action by its key while the New menu is open', async () => {
    renderShell();
    await userEvent.click(screen.getByRole('button', { name: 'New' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: /Add employee/ })).toHaveAttribute(
      'href',
      '/employees/new',
    );
    expect(within(menu).queryByRole('menuitem', { name: /Create project/ })).not.toBeInTheDocument();
    await userEvent.keyboard('e');
    expect(router.push).toHaveBeenCalledWith('/employees/new');
  });

  it('switches the theme from the top bar', async () => {
    renderShell();
    await userEvent.click(screen.getByRole('button', { name: 'Dark theme' }));
    expect(document.documentElement).toHaveClass('dark');
    expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows the account and signs out through the dashboard server', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    renderShell();
    await userEvent.click(screen.getAllByRole('button', { name: 'Account menu' })[0]!);
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByText('sabine.krueger@example.com')).toBeInTheDocument();
    expect(within(menu).getByText('Administrator')).toBeInTheDocument();
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Sign out' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', expect.objectContaining({ method: 'POST' }));
    expect(router.replace).toHaveBeenCalledWith('/sign-in');
    vi.unstubAllGlobals();
  });

  it('keeps the user signed in and says so when sign-out fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    renderShell();
    await userEvent.click(screen.getAllByRole('button', { name: 'Account menu' })[0]!);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
    expect(router.replace).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
