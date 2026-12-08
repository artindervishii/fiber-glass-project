import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import type { EmployeeSummary } from './api';
import { EmployeesDirectory } from './EmployeesDirectory';

/** The address the directory reads its filters from, and the router it writes them back with. */
const navigation = vi.hoisted(() => ({ search: '', replace: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: navigation.push, replace: navigation.replace, refresh: vi.fn() }),
  usePathname: () => '/employees',
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

/** Backend calls through the typed client. */
const backend = vi.hoisted(() => ({ GET: vi.fn() }));
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  api: backend,
}));

function reply(data: unknown) {
  return { data, error: undefined, response: new Response(null, { status: 200 }) };
}

const page = <T,>(items: T[]) => ({ items, page: 0, size: 20, totalItems: items.length, totalPages: 1 });

const rows: EmployeeSummary[] = [
  {
    id: 'e-1',
    employeeNumber: 'FG-2041',
    firstName: 'Arben',
    lastName: 'Krasniqi',
    displayName: 'Arben Krasniqi',
    active: true,
    team: { id: 't-4', name: 'Crew 4' },
    supervisor: { id: 'e-9', employeeNumber: 'FG-1001', displayName: 'Markus Vogel' },
    workSchedule: { id: 'ws-1', name: 'Full time 40 h (Mon–Fri)', weeklyMinutes: 2400 },
    attendanceState: 'WORKING',
  },
  {
    id: 'e-2',
    employeeNumber: 'FG-2071',
    firstName: 'Florian',
    lastName: 'Keller',
    displayName: 'Florian Keller',
    active: true,
    workSchedule: { id: 'ws-2', name: 'Apprentice 35 h', weeklyMinutes: 2100 },
    attendanceState: 'NOT_WORKING',
    setupState: 'TEMPORARY_PASSWORD_EXPIRED',
  },
];

const admin: Access = {
  userId: 'u-1',
  employeeId: 'e-9004',
  roles: ['ADMIN'],
  canUseDashboard: true,
  permissions: [
    { code: 'employees.read', scope: 'ALL' },
    { code: 'employees.manage', scope: 'ALL' },
    { code: 'attendance.read', scope: 'ALL' },
  ],
};

type ListCall = [string, { params?: { query?: Record<string, unknown> } }];
const listQueries = () =>
  (backend.GET.mock.calls as ListCall[])
    .filter(([path, init]) => path === '/api/v1/employees' && (init.params?.query?.size ?? 0) !== 1)
    .map(([, init]) => init.params?.query ?? {});

function renderDirectory(access: Access = admin) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <AccessProvider access={access}>
        <EmployeesDirectory />
      </AccessProvider>
    </QueryClientProvider>,
  );
}

/** Window width as `matchMedia` reports it (jsdom has none). */
const screenWidth = vi.hoisted(() => ({ px: 1440 }));
beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: screenWidth.px >= Number(/min-width: (\d+)px/.exec(query)?.[1] ?? 0),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  });
});

beforeEach(() => {
  screenWidth.px = 1440;
  navigation.search = '';
  navigation.replace.mockReset();
  backend.GET.mockReset();
  backend.GET.mockImplementation((path: string) =>
    Promise.resolve(
      reply(path === '/api/v1/employees' ? page(rows) : path === '/api/v1/roles' ? [] : page([])),
    ),
  );
});

describe('the employee directory', () => {
  it('shows supervisor, weekly hours and today’s state from each row', async () => {
    renderDirectory();
    expect(await screen.findByRole('columnheader', { name: 'Job title' })).toBeInTheDocument();
    const arben = await screen.findByRole('row', { name: /Arben Krasniqi/ });
    expect(within(arben).getByText('Markus Vogel')).toBeInTheDocument();
    expect(within(arben).getByText('40:00')).toHaveAttribute('title', 'Full time 40 h (Mon–Fri)');
    expect(within(arben).getByText('Working')).toBeInTheDocument();

    const florian = screen.getByRole('row', { name: /Florian Keller/ });
    expect(within(florian).getByText('35:00')).toBeInTheDocument();
    expect(within(florian).getByText('Not working')).toBeInTheDocument();
  });

  it('shows how far an account is set up until the employee chose a password', async () => {
    renderDirectory();
    const florian = await screen.findByRole('row', { name: /Florian Keller/ });
    expect(within(florian).getByText('Temporary password expired')).toBeInTheDocument();
    const arben = screen.getByRole('row', { name: /Arben Krasniqi/ });
    expect(within(arben).queryByText(/Temporary password|Invited/)).not.toBeInTheDocument();
  });

  it('starts without job title below 1440 px but keeps weekly hours from 1280 px', async () => {
    screenWidth.px = 1280;
    renderDirectory();
    await screen.findByRole('row', { name: /Arben Krasniqi/ });
    expect(screen.queryByRole('columnheader', { name: 'Job title' })).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Weekly hours' })).toBeInTheDocument();
  });

  it('starts without job title and weekly hours below 1280 px, and shows them again from the Columns menu', async () => {
    screenWidth.px = 1024;
    renderDirectory();
    await screen.findByRole('row', { name: /Arben Krasniqi/ });
    expect(screen.queryByRole('columnheader', { name: 'Job title' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Weekly hours' })).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Today' })).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Columns' }));
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Weekly hours' }));
    // The menu stays open for more choices and hides the page from assistive tech until it closes.
    await user.keyboard('{Escape}');
    expect(await screen.findByRole('columnheader', { name: 'Weekly hours' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Job title' })).not.toBeInTheDocument();
  });

  it('leaves out today’s state for an account that may not read attendance', async () => {
    renderDirectory({ ...admin, permissions: admin.permissions.filter((p) => p.code !== 'attendance.read') });
    await screen.findByRole('row', { name: /Arben Krasniqi/ });
    expect(screen.queryByRole('columnheader', { name: 'Today' })).not.toBeInTheDocument();
  });

  it('asks the backend for the invitation state in the address and writes a new choice back', async () => {
    navigation.search = 'invitation=EXPIRED';
    renderDirectory();
    await screen.findByRole('row', { name: /Arben Krasniqi/ });
    expect(listQueries().at(-1)).toMatchObject({ invitation: 'EXPIRED', active: true });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /^Invitation/ }));
    await user.click(screen.getByRole('button', { name: 'Waiting' }));
    expect(navigation.replace).toHaveBeenLastCalledWith('/employees?invitation=PENDING', { scroll: false });
  });

  it('ignores an invitation state the backend does not know', async () => {
    navigation.search = 'invitation=SOMETIMES';
    renderDirectory();
    await screen.findByRole('row', { name: /Arben Krasniqi/ });
    expect(listQueries().at(-1)).not.toHaveProperty('invitation');
  });
});
