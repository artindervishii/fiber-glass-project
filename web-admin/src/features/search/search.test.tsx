import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SearchDialog } from '@/features/shell/SearchDialog';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import type { RecentEntry, SearchGroup } from './api';
import { matchRanges } from './highlight';
import { resultHref } from './resultView';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/' }));

const backend = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }));
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  api: backend,
}));

const arben = { id: 'e-41', displayName: 'Arben Krasniqi', employeeNumber: 'FG-2041' };

const groups: SearchGroup[] = [
  {
    type: 'EMPLOYEE',
    totalItems: 1,
    items: [{ type: 'EMPLOYEE', id: 'e-41', title: 'Arben Krasniqi', subtitle: 'FG-2041 · Crew 4' }],
  },
  {
    type: 'LEAVE_REQUEST',
    totalItems: 1,
    items: [
      {
        type: 'LEAVE_REQUEST',
        id: 'l-9',
        title: 'L-2026-0042',
        subtitle: 'Arben Krasniqi',
        employee: arben,
        date: '2026-12-04',
        status: 'PENDING',
      },
    ],
  },
  {
    type: 'TIME_CORRECTION',
    totalItems: 1,
    items: [
      {
        type: 'TIME_CORRECTION',
        id: 'c-3',
        title: 'FORGOT_TO_STOP',
        employee: arben,
        date: '2026-11-26',
        status: 'APPROVED',
      },
    ],
  },
];

const recent: RecentEntry[] = [
  {
    id: 'r-1',
    kind: 'RESULT',
    usedAt: '2026-12-03T08:00:00Z',
    result: { type: 'TEAM', id: 't-4', title: 'Crew 4', subtitle: 'Fibre Crew Leipzig North' },
  },
  { id: 'r-2', kind: 'QUERY', usedAt: '2026-12-02T08:00:00Z', query: 'gohlis' },
];

function reply(data: unknown) {
  return { data, error: undefined, response: new Response(null, { status: 200 }) };
}

function answer(found: (q: string, archived: boolean) => SearchGroup[] = () => groups) {
  backend.GET.mockImplementation(
    async (path: string, init: { params?: { query?: { q?: string; includeArchived?: boolean } } } = {}) => {
      if (path === '/api/v1/search/recent') return reply({ items: recent });
      const query = init.params?.query ?? {};
      return reply({ query: query.q, groups: found(query.q ?? '', query.includeArchived ?? false) });
    },
  );
  backend.POST.mockResolvedValue(reply({}));
}

const access: Access = {
  userId: 'u-1',
  employeeId: 'e-1',
  roles: ['ADMIN'],
  canUseDashboard: true,
  permissions: [
    { code: 'employees.manage' },
    { code: 'employees.read', scope: 'ALL' },
    { code: 'leave.read', scope: 'ALL' },
  ],
};

function renderSearch() {
  const onOpenChange = vi.fn();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <AccessProvider access={access}>
        <SearchDialog open onOpenChange={onOpenChange} />
      </AccessProvider>
    </QueryClientProvider>,
  );
  return { onOpenChange, input: screen.getByRole('combobox') };
}

beforeEach(() => {
  backend.GET.mockReset();
  backend.POST.mockReset();
  router.push.mockClear();
});

describe('search helpers', () => {
  it('finds the typed words in names, ignoring case and accents', () => {
    expect(matchRanges('Arben Krasniqi', 'kras')).toEqual([[6, 10]]);
    expect(matchRanges('Dragan Ilić', 'ilic')).toEqual([[7, 11]]);
    expect(matchRanges('Crew 4 Leipzig', 'leip crew')).toEqual([
      [0, 4],
      [7, 11],
    ]);
    expect(matchRanges('Crew 4', '')).toEqual([]);
  });

  it('links every result type to its record', () => {
    expect(resultHref({ type: 'EMPLOYEE', id: 'e-1' })).toBe('/employees/e-1');
    expect(resultHref({ type: 'TEAM', id: 't-1' })).toBe('/teams/t-1');
    expect(resultHref({ type: 'JOB_SITE', id: 's-1' })).toBe('/projects/job-sites/s-1');
    expect(resultHref({ type: 'TIME_CORRECTION', id: 'c-1' })).toBe('/time-corrections/c-1');
  });
});

describe('global search', () => {
  it('starts with the recent searches and quick actions', async () => {
    answer();
    const { input } = renderSearch();
    const crew = await screen.findByRole('option', { name: /Crew 4.*Team · Fibre Crew Leipzig North/ });
    expect(crew).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('group', { name: 'Quick actions' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('option', { name: /gohlis/ }));
    expect(input).toHaveValue('gohlis');
  });

  it('shows records by type and opens one, remembering it', async () => {
    answer();
    const { input, onOpenChange } = renderSearch();
    await userEvent.type(input, 'kras');
    const employees = await screen.findByRole('group', { name: 'Employees' });
    const arbenRow = within(employees).getByRole('option', { name: /Arben Krasniqi/ });
    expect(arbenRow.querySelector('mark')).toHaveTextContent('Kras');
    expect(
      screen.getByRole('option', {
        name: /Arben Krasniqi · Leave request L-2026-0042.*From Fri 4 Dec.*Pending/,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: /Arben Krasniqi · Thu 26 Nov.*forgot to clock out.*Approved/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('3 results')).toBeInTheDocument();

    await userEvent.keyboard('{Enter}');
    expect(router.push).toHaveBeenCalledWith('/employees/e-41');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(backend.POST).toHaveBeenCalledWith('/api/v1/search/recent', {
      body: { resultType: 'EMPLOYEE', resultId: 'e-41' },
    });
  });

  it('jumps to pages inside sections the account may open, such as leave balances and its own security', async () => {
    answer(() => []);
    const { input, onOpenChange } = renderSearch();
    await userEvent.type(input, 'balances');
    const pages = await screen.findByRole('group', { name: 'Jump to' });
    expect(
      within(pages).getByRole('option', { name: /Leave balances.*Leave Management/ }),
    ).toBeInTheDocument();

    await userEvent.clear(input);
    await userEvent.type(input, 'security');
    await userEvent.click(await screen.findByRole('option', { name: /Security and account.*Settings/ }));
    expect(router.push).toHaveBeenCalledWith('/settings/security');
    expect(onOpenChange).toHaveBeenCalledWith(false);

    // Without qualifications or company-settings permissions those pages stay out of the results.
    await userEvent.clear(input);
    await userEvent.type(input, 'matrix');
    expect(await screen.findByText('No results for “matrix”')).toBeInTheDocument();
    await userEvent.clear(input);
    await userEvent.type(input, 'company');
    expect(await screen.findByText('No results for “company”')).toBeInTheDocument();
  });

  it('offers archived records when nothing matches', async () => {
    answer((q, archived) => (archived ? groups.slice(0, 1) : []));
    const { input } = renderSearch();
    await userEvent.type(input, 'krasnici');
    expect(await screen.findByText('No results for “krasnici”')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Search archived records' }));
    expect(await screen.findByRole('option', { name: /Arben Krasniqi/ })).toBeInTheDocument();
    await waitFor(() =>
      expect(backend.GET).toHaveBeenLastCalledWith(
        '/api/v1/search',
        expect.objectContaining({
          params: { query: { q: 'krasnici', limit: 5, includeArchived: true } },
        }),
      ),
    );
  });
});
