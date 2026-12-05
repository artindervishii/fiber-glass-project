import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import type { Briefing, BriefingSummary, Recipient } from './api';
import { EditBriefing, NewBriefing } from './BriefingForm';
import { BriefingPage } from './BriefingPage';
import { Briefings } from './Briefings';
import { briefingBody, briefingDefaults, briefingValues, contentBlocks } from './briefingView';

/** Form flows type and click a lot; under a full parallel run they need more than the 5 s default. */
const LONG_FLOW_MS = 15_000;

const navigation = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  search: new URLSearchParams(),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: navigation.push, replace: navigation.replace, refresh: vi.fn() }),
  usePathname: () => '/safety-briefings',
  useSearchParams: () => navigation.search,
}));

const backend = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), PUT: vi.fn(), DELETE: vi.fn() }));
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  api: backend,
}));

function reply(data: unknown, status = 200) {
  return { data, error: undefined, response: new Response(null, { status }) };
}

function problem(status: number, code: string) {
  const body = { type: 'about:blank', title: code, status, code, reference: 'REF-7' };
  return { data: undefined, error: body, response: new Response(null, { status }) };
}

function page<T>(items: T[], totalItems = items.length) {
  return { items, page: 0, size: 20, totalItems, totalPages: 1 };
}

const annual: Briefing = {
  id: 'b-1',
  title: 'Annual safety instruction 2026',
  status: 'PUBLISHED',
  dueOn: '2099-12-15',
  publishedAt: '2026-12-01T08:00:00Z',
  repeatEveryMonths: 12,
  audienceType: 'ALL',
  recipients: 48,
  confirmed: 41,
  overdue: 0,
  updatedAt: '2026-12-01T08:00:00Z',
  version: 3,
  content: 'Wear your helmet on every site.\n\n- Check the trench shoring\n- Report damaged cables',
  contactPerson: { name: 'Sabine Krüger', phone: '+49 341 555 0101' },
  audience: { type: 'ALL' },
  questions: [
    {
      id: 'q-1',
      text: 'When do you wear a helmet?',
      options: [
        { id: 'o-1', text: 'Only in the trench' },
        { id: 'o-2', text: 'On every site' },
      ],
      correctOptionId: 'o-2',
    },
  ],
};

const draft: Briefing = {
  ...annual,
  id: 'b-2',
  title: 'Working near overhead lines',
  status: 'DRAFT',
  publishedAt: undefined,
  repeatEveryMonths: undefined,
  audienceType: 'TEAMS',
  recipients: 0,
  confirmed: 0,
  overdue: 0,
  version: 5,
  audience: {
    type: 'TEAMS',
    teams: [
      { id: 't-1', name: 'Crew 1' },
      { id: 't-2', name: 'Crew 2' },
    ],
  },
};

const lateList: BriefingSummary = {
  ...annual,
  id: 'b-3',
  title: 'Ladder safety',
  dueOn: '2026-11-20',
  overdue: 4,
};

const teams = [
  { id: 't-1', name: 'Crew 1', active: true, memberCount: 8, supervisors: [] },
  { id: 't-2', name: 'Crew 2', active: true, memberCount: 9, supervisors: [] },
];

const tobias: Recipient = {
  employee: { id: 'e-1', displayName: 'Tobias Schmitt', employeeNumber: 'FG-0101' },
  team: { id: 't-1', name: 'Crew 1' },
  status: 'CONFIRMED',
  overdue: false,
  confirmedAt: '2026-12-02T07:12:00Z',
  attempts: 2,
};

const lukas: Recipient = {
  employee: { id: 'e-2', displayName: 'Lukas Hoffmann', employeeNumber: 'FG-0144' },
  team: { id: 't-1', name: 'Crew 1' },
  status: 'PENDING',
  overdue: true,
  attempts: 0,
};

function access(permissions: Access['permissions']): Access {
  return { userId: 'u-1', employeeId: 'e-9', roles: ['HR'], canUseDashboard: true, permissions };
}

const hr = access([
  { code: 'briefings.read', scope: 'ALL' },
  { code: 'briefings.manage' },
  { code: 'employees.read', scope: 'ALL' },
]);
const supervisor = access([
  { code: 'briefings.read', scope: 'TEAM' },
  { code: 'employees.read', scope: 'TEAM' },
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
  backend.GET.mockReset();
  backend.POST.mockReset();
  backend.PUT.mockReset();
  backend.DELETE.mockReset();
  navigation.push.mockReset();
  navigation.replace.mockReset();
  navigation.search = new URLSearchParams();
});

describe('briefing view', () => {
  it('reads paragraphs and "- " lists from plain text', () => {
    expect(contentBlocks('Intro line\nsecond line\n\n- one\n-  two\nAfter the list\n\n\n')).toEqual([
      { kind: 'paragraph', text: 'Intro line\nsecond line' },
      { kind: 'list', items: ['one', 'two'] },
      { kind: 'paragraph', text: 'After the list' },
    ]);
    expect(contentBlocks('<b>not html</b>')).toEqual([{ kind: 'paragraph', text: '<b>not html</b>' }]);
  });

  it('sends only what the chosen contact, audience and repeat use', () => {
    const values = {
      ...briefingDefaults(),
      title: ' Ladders ',
      content: 'Three points of contact.',
      contactKind: 'NAME' as const,
      contactName: ' Sabine Krüger ',
      contactPhone: '',
      audience: 'EMPLOYEES' as const,
      teams: [{ id: 't-1', name: 'Crew 1' }],
      employees: [{ id: 'e-1', name: 'Tobias Schmitt', employeeNumber: 'FG-0101' }],
      dueOn: '2099-01-15',
      repeat: false,
      questions: [{ text: 'How many points?', options: [{ text: 'Two' }, { text: 'Three' }], correct: 1 }],
    };
    expect(briefingBody(values, 7)).toEqual({
      title: 'Ladders',
      content: 'Three points of contact.',
      contactPerson: { name: 'Sabine Krüger' },
      audience: { type: 'EMPLOYEES', employeeIds: ['e-1'] },
      dueOn: '2099-01-15',
      questions: [
        { text: 'How many points?', options: [{ text: 'Two' }, { text: 'Three' }], correctOptionIndex: 1 },
      ],
      version: 7,
    });
    expect(briefingBody({ ...values, repeat: true, repeatMonths: '12' })).toMatchObject({
      repeatEveryMonths: 12,
    });
  });

  it('marks the stored correct option when a draft is opened', () => {
    expect(briefingValues(annual).questions[0]).toEqual({
      text: 'When do you wear a helmet?',
      options: [{ text: 'Only in the trench' }, { text: 'On every site' }],
      correct: 1,
    });
    expect(briefingValues(annual)).toMatchObject({ contactKind: 'NAME', repeat: true, repeatMonths: '12' });
  });
});

describe('briefing list', () => {
  it('shows progress for published briefings and highlights overdue ones', async () => {
    backend.GET.mockResolvedValue(reply(page<BriefingSummary>([annual, draft, lateList])));
    renderAs(hr, <Briefings />);

    await screen.findByText('Annual safety instruction 2026');
    const table = screen.getByRole('table', { name: 'Safety Briefings' });
    const rows = within(table).getAllByRole('row');
    expect(within(rows[1]!).getByText('41 of 48')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Repeats every 12 months')).toBeInTheDocument();
    expect(within(rows[2]!).getAllByText('Not published')).toHaveLength(2);
    expect(within(rows[3]!).getByText('Confirmations overdue')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New briefing' })).toHaveAttribute(
      'href',
      '/safety-briefings/new',
    );

    await userEvent.click(within(rows[1]!).getByText('Annual safety instruction 2026'));
    expect(navigation.push).toHaveBeenCalledWith('/safety-briefings/b-1');
  });

  it('asks for overdue briefings when the dashboard link says so', async () => {
    navigation.search = new URLSearchParams('overdue=1');
    backend.GET.mockResolvedValue(reply(page([lateList])));
    renderAs(supervisor, <Briefings />);

    await screen.findByText('Ladder safety');
    expect(backend.GET.mock.calls[0]![1].params.query).toMatchObject({ overdueOnly: true, page: 0 });
    expect(screen.queryByRole('link', { name: 'New briefing' })).not.toBeInTheDocument();
  });
});

describe('briefing form', () => {
  it(
    'checks the required fields before saving a new draft',
    async () => {
      backend.GET.mockResolvedValue(reply(page(teams)));
      renderAs(hr, <NewBriefing />);

      await userEvent.click(screen.getAllByRole('button', { name: 'Save draft' })[0]!);
      expect(await screen.findByText('Enter a title.')).toBeInTheDocument();
      expect(screen.getByText('Enter the text.')).toBeInTheDocument();
      expect(screen.getByText('Choose the contact person.')).toBeInTheDocument();
      expect(screen.getByText('Choose the due date.')).toBeInTheDocument();
      expect(backend.POST).not.toHaveBeenCalled();
    },
    LONG_FLOW_MS,
  );

  it(
    'edits questions and publishes the saved draft after confirming the reach',
    async () => {
      backend.GET.mockImplementation(async (path: string) => {
        if (path === '/api/v1/briefings/{briefingId}') return reply(draft);
        return reply(page(teams));
      });
      backend.PUT.mockImplementation(async (_path: string, init: { body: { version: number } }) =>
        reply({ ...draft, version: init.body.version + 1 }),
      );
      backend.POST.mockResolvedValue(reply({ ...draft, status: 'PUBLISHED', recipients: 17 }));
      renderAs(hr, <EditBriefing id="b-2" />);

      await screen.findByDisplayValue('Working near overhead lines');
      expect(await screen.findByText('About 17 people today')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('radio', { name: 'Answer 1 is correct' }));

      await userEvent.click(screen.getAllByRole('button', { name: 'Publish' })[0]!);
      const dialog = await screen.findByRole('dialog', { name: 'Publish this briefing?' });
      expect(within(dialog).getByText(/About 17 people get a notification/)).toBeInTheDocument();
      await userEvent.click(within(dialog).getByRole('button', { name: 'Publish to 17 people' }));

      await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/safety-briefings/b-2'));
      const [, update] = backend.PUT.mock.calls[0]!;
      expect(update.params.path).toEqual({ briefingId: 'b-2' });
      expect(update.body).toMatchObject({
        version: 5,
        audience: { type: 'TEAMS', teamIds: ['t-1', 't-2'] },
        questions: [{ text: 'When do you wear a helmet?', correctOptionIndex: 0 }],
      });
      expect(backend.POST).toHaveBeenCalledWith('/api/v1/briefings/{briefingId}/publish', {
        params: { path: { briefingId: 'b-2' } },
      });
    },
    LONG_FLOW_MS,
  );

  it('does not edit a published briefing', async () => {
    backend.GET.mockResolvedValue(reply(annual));
    renderAs(hr, <EditBriefing id="b-1" />);
    expect(await screen.findByText('This briefing is no longer a draft')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open briefing' })).toHaveAttribute(
      'href',
      '/safety-briefings/b-1',
    );
  });
});

describe('briefing page', () => {
  function serve(briefing: Briefing) {
    backend.GET.mockImplementation(async (path: string) => {
      if (path === '/api/v1/briefings/{briefingId}') return reply(briefing);
      if (path === '/api/v1/briefings/{briefingId}/recipients') return reply(page([tobias, lukas]));
      return reply(page([]));
    });
  }

  it('shows the content, the counts and each recipient', async () => {
    serve(annual);
    renderAs(hr, <BriefingPage id="b-1" />);

    expect(
      await screen.findByRole('heading', { name: 'Annual safety instruction 2026' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Check the trench shoring')).toBeInTheDocument();
    expect(screen.getByText('On every site')).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: 'Recipients' });
    await within(table).findByText('Tobias Schmitt');
    const rows = within(table).getAllByRole('row');
    expect(within(rows[1]!).getByText('Confirmed')).toBeInTheDocument();
    expect(within(rows[2]!).getByText('Overdue')).toBeInTheDocument();
  });

  it('reminds the pending recipients after asking, and explains the hourly limit', async () => {
    serve(annual);
    backend.POST.mockResolvedValueOnce(problem(409, 'CONFLICT')).mockResolvedValueOnce(
      reply({ notified: 7 }),
    );
    renderAs(hr, <BriefingPage id="b-1" />);

    await userEvent.click(await screen.findByRole('button', { name: 'Remind pending' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remind pending recipients?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remind 7 people' }));
    expect(await within(dialog).findByText('A reminder was sent less than an hour ago')).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Remind 7 people' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(backend.POST).toHaveBeenLastCalledWith('/api/v1/briefings/{briefingId}/remind', {
      params: { path: { briefingId: 'b-1' } },
    });
  });

  it('gives a supervisor the proof but no managing actions', async () => {
    serve(annual);
    renderAs(supervisor, <BriefingPage id="b-1" />);

    expect(await screen.findByRole('button', { name: 'Proof' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remind pending' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument();
  });

  it('shows a draft archived before publishing as never sent, without a proof', async () => {
    serve({ ...draft, status: 'ARCHIVED' });
    renderAs(hr, <BriefingPage id="b-2" />);

    expect(
      await screen.findByText(
        'It was archived before it was published, so nobody received it. Duplicate it to use it again.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Crew 2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Proof' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Recipients' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More' })).toBeInTheDocument();
  });

  it('says when the briefing does not exist', async () => {
    backend.GET.mockResolvedValue(problem(404, 'NOT_FOUND'));
    renderAs(hr, <BriefingPage id="gone" />);
    expect(await screen.findByText('Briefing not found')).toBeInTheDocument();
  });
});
