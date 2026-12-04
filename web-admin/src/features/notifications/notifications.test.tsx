import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { notify } from '@/components/feedback/Toaster';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import { AnnouncementPage } from './AnnouncementPage';
import { Announcements } from './Announcements';
import { announcementBody, composeDefaults, composeFrom, zonedInstant, zonedParts } from './announcementView';
import type { Announcement, Recipient } from './api';
import { EditAnnouncement, NewAnnouncement } from './Compose';

/** Multi-step form flows type and click a lot; under a full parallel run they need more than the 5 s default. */
const LONG_FLOW_MS = 15_000;

const navigation = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: navigation.push, replace: navigation.replace, refresh: vi.fn() }),
  usePathname: () => '/notifications',
  useSearchParams: () => new URLSearchParams(),
}));

/** Backend calls through the typed client. */
const backend = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), PUT: vi.fn(), DELETE: vi.fn() }));
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  api: backend,
}));

function reply(data: unknown, status = 200) {
  return { data, error: undefined, response: new Response(null, { status }) };
}

function problem(status: number, code: string, fieldErrors?: { field: string; code: string }[]) {
  const body = { type: 'about:blank', title: code, status, code, reference: 'REF-9', fieldErrors };
  return { data: undefined, error: body, response: new Response(null, { status }) };
}

function page<T>(items: T[], totalItems = items.length) {
  return { items, page: 0, size: 20, totalItems, totalPages: 1 };
}

const winterTyres: Announcement = {
  id: 'a-1',
  status: 'SENT',
  title: 'Winter tyre check',
  body: 'All vans must be on winter tyres by Tuesday.',
  audience: 'TEAMS',
  teams: [
    { id: 't-1', name: 'Crew 1' },
    { id: 't-2', name: 'Crew 2' },
  ],
  employees: [],
  priority: 'IMPORTANT',
  publishedAt: '2026-11-30T09:46:00Z',
  publishedBy: { userId: 'u-1', name: 'Sabine Krüger' },
  recipientCount: 24,
  deliveredCount: 23,
  readCount: 5,
  confirmedCount: 3,
  confirmationRequested: true,
  createdAt: '2026-11-30T09:40:00Z',
  updatedAt: '2026-11-30T09:46:00Z',
  version: 2,
};

const depotDraft: Announcement = {
  ...winterTyres,
  id: 'a-2',
  status: 'DRAFT',
  title: 'Depot closed on 24 Dec',
  body: '',
  audience: 'ALL',
  teams: [],
  priority: 'NORMAL',
  publishedAt: undefined,
  recipientCount: 48,
  deliveredCount: 0,
  readCount: 0,
  confirmedCount: 0,
  confirmationRequested: false,
  version: 5,
};

const scheduled: Announcement = {
  ...depotDraft,
  id: 'a-3',
  status: 'SCHEDULED',
  body: 'Collect material by Wednesday.',
  scheduledFor: '2026-12-14T06:00:00Z',
};

const tobias: Recipient = {
  employee: { id: 'e-1', displayName: 'Tobias Schmitt', employeeNumber: 'FG-0101' },
  team: { id: 't-1', name: 'Crew 1' },
  status: 'CONFIRMED',
  readAt: '2026-11-30T09:47:00Z',
  confirmedAt: '2026-11-30T09:47:00Z',
};

const lukas: Recipient = {
  employee: { id: 'e-2', displayName: 'Lukas Hoffmann', employeeNumber: 'FG-0144' },
  team: { id: 't-6', name: 'Crew 6' },
  status: 'WAITING',
};

const teams = [
  { id: 't-1', name: 'Crew 1', active: true, memberCount: 8, supervisors: [] },
  { id: 't-2', name: 'Crew 2', active: true, memberCount: 9, supervisors: [] },
];

function access(permissions: Access['permissions']): Access {
  return { userId: 'u-1', employeeId: 'e-9', roles: ['ADMIN'], canUseDashboard: true, permissions };
}

const publisher = access([
  { code: 'announcements.publish', scope: 'ALL' },
  { code: 'employees.read', scope: 'ALL' },
]);
const reader = access([{ code: 'employees.read', scope: 'TEAM' }]);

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
});

describe('announcement view', () => {
  it('turns a day and time in a time zone into an instant and back, also in summer', () => {
    expect(zonedInstant('2026-12-14', '07:00', 'Europe/Berlin')).toBe('2026-12-14T06:00:00.000Z');
    expect(zonedInstant('2026-07-01', '07:00', 'Europe/Berlin')).toBe('2026-07-01T05:00:00.000Z');
    expect(zonedInstant('2026-03-29', '08:30', 'Europe/Berlin')).toBe('2026-03-29T06:30:00.000Z');
    expect(zonedParts('2026-12-14T06:00:00Z', 'Europe/Berlin')).toEqual({
      date: '2026-12-14',
      time: '07:00',
    });
  });

  it('sends only what the chosen action and audience need', () => {
    const values = {
      ...composeDefaults(),
      title: '  Depot closed  ',
      body: '',
      audience: 'TEAMS' as const,
      teams: [{ id: 't-1', name: 'Crew 1' }],
      employees: [{ id: 'e-1', name: 'Tobias Schmitt', employeeNumber: 'FG-0101' }],
      date: '2026-12-14',
    };
    expect(announcementBody(values, 'DRAFT', 'Europe/Berlin')).toEqual({
      title: 'Depot closed',
      audience: 'TEAMS',
      teamIds: ['t-1'],
      priority: 'IMPORTANT',
      status: 'DRAFT',
    });
    expect(
      announcementBody(
        { ...values, body: 'Text', confirmationRequested: true },
        'SCHEDULED',
        'Europe/Berlin',
      ),
    ).toEqual({
      title: 'Depot closed',
      body: 'Text',
      audience: 'TEAMS',
      teamIds: ['t-1'],
      priority: 'IMPORTANT',
      status: 'SCHEDULED',
      scheduledFor: '2026-12-14T06:00:00.000Z',
      confirmationRequested: true,
    });
  });

  it('fills the form from a stored announcement, and a copy is sent now', () => {
    expect(composeFrom(scheduled, 'Europe/Berlin')).toMatchObject({
      delivery: 'LATER',
      date: '2026-12-14',
      time: '07:00',
      priority: 'NORMAL',
    });
    expect(composeFrom(scheduled, 'Europe/Berlin', true)).toMatchObject({ delivery: 'NOW', date: undefined });
    expect(composeFrom(winterTyres, 'Europe/Berlin').teams).toEqual([
      { id: 't-1', name: 'Crew 1' },
      { id: 't-2', name: 'Crew 2' },
    ]);
  });
});

describe('announcement list', () => {
  it('sends people who may not publish to the system alerts', () => {
    renderAs(reader, <Announcements />);
    expect(navigation.replace).toHaveBeenCalledWith('/notifications/alerts');
    expect(backend.GET).not.toHaveBeenCalled();
  });

  it('lists sent announcements with their reach and opens one', async () => {
    backend.GET.mockImplementation(
      async (_path: string, init: { params: { query: { size: number; status: string[] } } }) => {
        const { size, status } = init.params.query;
        if (size === 1) return reply(page([], status[0] === 'DRAFT' ? 2 : 1));
        return reply(page([winterTyres]));
      },
    );
    const user = userEvent.setup();
    renderAs(publisher, <Announcements />);

    const row = await screen.findByRole('row', { name: /Winter tyre check/ });
    expect(within(row).getByText('Crew 1, Crew 2')).toBeInTheDocument();
    expect(within(row).getByText('24 recipients')).toBeInTheDocument();
    expect(within(row).getByText('23 of 24')).toBeInTheDocument();
    expect(within(row).getByRole('meter', { name: 'Read' })).toHaveAttribute('aria-valuetext', '5 of 24');
    expect(backend.GET.mock.calls[0]![1].params.query.status).toEqual(['SENT', 'SCHEDULED']);

    await user.click(within(row).getByText('Winter tyre check'));
    expect(navigation.push).toHaveBeenCalledWith('/notifications/a-1');
  });

  it('switches to the drafts and keeps the view in the address', async () => {
    backend.GET.mockImplementation(async (_path: string, init: { params: { query: { size: number } } }) =>
      init.params.query.size === 1 ? reply(page([], 1)) : reply(page([depotDraft])),
    );
    const user = userEvent.setup();
    renderAs(publisher, <Announcements />);
    await screen.findByRole('row', { name: /Depot closed/ });

    await user.click(screen.getByRole('radio', { name: /Drafts/ }));
    expect(navigation.replace).toHaveBeenCalledWith('/notifications?view=drafts', { scroll: false });
    await waitFor(() =>
      expect(backend.GET).toHaveBeenCalledWith(
        '/api/v1/announcements',
        expect.objectContaining({
          params: { query: expect.objectContaining({ status: ['DRAFT'], size: 20 }) },
        }),
      ),
    );
    expect(await screen.findByRole('columnheader', { name: 'Last saved' })).toBeInTheDocument();
  });
});

describe('compose', () => {
  function serveCompose() {
    backend.GET.mockImplementation(async (path: string) => {
      if (path === '/api/v1/teams') return reply(page(teams));
      throw new Error(`Unexpected GET ${path}`);
    });
    backend.POST.mockImplementation(async (path: string) => {
      if (path === '/api/v1/announcements/audience-preview') {
        return reply({ recipientCount: 17, pushReachableCount: 15, notSeenTodayCount: 2 });
      }
      throw new Error(`Unexpected POST ${path}`);
    });
  }

  it('says who it reaches and what the push shows', async () => {
    serveCompose();
    const user = userEvent.setup();
    renderAs(publisher, <NewAnnouncement />);

    expect(
      await screen.findByText('17 employees · 15 devices reachable by push · 2 not seen in the app today'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Send to 17 employees' })[0]).toBeInTheDocument();
    expect(screen.getByText(/The title can appear on lock screens/)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Title'), 'Road closure');
    const push = screen.getByRole('region', { name: 'Push and lock screen' });
    expect(within(push).getByText('Company news')).toBeInTheDocument();
    expect(within(push).getByText('Road closure')).toBeInTheDocument();
    expect(within(push).getByText('Without sound')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /^Normal/ }));
    expect(within(push).getByText(/No push/)).toBeInTheDocument();
  });

  it('needs only a title for a draft, but the message and an audience to send', async () => {
    serveCompose();
    const user = userEvent.setup();
    renderAs(publisher, <NewAnnouncement />);
    await screen.findByText(/devices reachable by push/);

    await user.click(screen.getByRole('radio', { name: 'Teams' }));
    const [send] = screen.getAllByRole('button', { name: 'Send' });
    await user.click(send!);
    expect(await screen.findByText('Enter a title.')).toBeInTheDocument();
    expect(screen.getByText('Write the message.')).toBeInTheDocument();
    expect(screen.getByText('Choose at least one team.')).toBeInTheDocument();

    backend.POST.mockResolvedValueOnce(reply({ ...depotDraft, id: 'a-9' }, 201));
    await user.type(screen.getByLabelText('Title'), 'Depot closed on 24 Dec');
    const [draft] = screen.getAllByRole('button', { name: 'Save draft' });
    await user.click(draft!);

    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/notifications/a-9/edit'));
    expect(backend.POST).toHaveBeenCalledWith('/api/v1/announcements', {
      body: {
        title: 'Depot closed on 24 Dec',
        audience: 'TEAMS',
        teamIds: [],
        priority: 'IMPORTANT',
        status: 'DRAFT',
      },
    });
  });

  it(
    'sends to the chosen teams and opens the sent announcement',
    async () => {
      serveCompose();
      const success = vi.spyOn(notify, 'success');
      const user = userEvent.setup();
      renderAs(publisher, <NewAnnouncement />);
      await screen.findByText(/devices reachable by push/);

      await user.type(screen.getByLabelText('Title'), 'Winter tyre check');
      await user.type(screen.getByLabelText('Message'), 'All vans must be on winter tyres.');
      backend.POST.mockImplementation(async (path: string) =>
        path === '/api/v1/announcements'
          ? reply({ ...winterTyres, id: 'a-7', recipientCount: 9 }, 201)
          : reply({ recipientCount: 9, pushReachableCount: 9, notSeenTodayCount: 0 }),
      );
      await user.click(screen.getByRole('radio', { name: 'Teams' }));
      const [addTeam] = screen.getAllByRole('button', { name: 'Add team' });
      await user.click(addTeam!);
      await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Crew 2 (9 members)' }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('radio', { name: /^Urgent/ }));
      await user.click(screen.getByRole('checkbox', { name: /confirm that they have read it/ }));

      const [send] = await screen.findAllByRole('button', { name: 'Send to 9 employees' });
      await user.click(send!);

      await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/notifications/a-7'));
      expect(backend.POST).toHaveBeenCalledWith('/api/v1/announcements', {
        body: {
          title: 'Winter tyre check',
          body: 'All vans must be on winter tyres.',
          audience: 'TEAMS',
          teamIds: ['t-2'],
          priority: 'URGENT',
          status: 'SENT',
          confirmationRequested: true,
        },
      });
      expect(success).toHaveBeenCalledWith('Announcement sent to 9 employees');
    },
    LONG_FLOW_MS,
  );

  it('marks a scheduled time the backend finds in the past', async () => {
    serveCompose();
    backend.GET.mockImplementation(async (path: string) => {
      if (path === '/api/v1/announcements/{announcementId}') return reply(scheduled);
      return reply(page(teams));
    });
    backend.PUT.mockResolvedValue(
      problem(400, 'VALIDATION_FAILED', [{ field: 'scheduledFor', code: 'TOO_SMALL' }]),
    );
    const user = userEvent.setup();
    renderAs(publisher, <EditAnnouncement id="a-3" />);

    expect(await screen.findByDisplayValue('Depot closed on 24 Dec')).toBeInTheDocument();
    const [schedule] = screen.getAllByRole('button', { name: 'Schedule' });
    await user.click(schedule!);

    expect(await screen.findByText('Choose a time in the future.')).toBeInTheDocument();
    expect(backend.PUT).toHaveBeenCalledWith('/api/v1/announcements/{announcementId}', {
      params: { path: { announcementId: 'a-3' } },
      body: expect.objectContaining({
        status: 'SCHEDULED',
        scheduledFor: '2026-12-14T06:00:00.000Z',
        version: 5,
      }),
    });
  });

  it('asks to reload when someone changed the announcement first', async () => {
    serveCompose();
    backend.GET.mockImplementation(async (path: string) => {
      if (path === '/api/v1/announcements/{announcementId}') return reply(depotDraft);
      return reply(page(teams));
    });
    backend.PUT.mockResolvedValue(problem(409, 'CONFLICT'));
    const user = userEvent.setup();
    renderAs(publisher, <EditAnnouncement id="a-2" />);

    await screen.findByDisplayValue('Depot closed on 24 Dec');
    const [draft] = screen.getAllByRole('button', { name: 'Save draft' });
    await user.click(draft!);

    expect(await screen.findByRole('dialog', { name: 'Announcement changed meanwhile' })).toBeInTheDocument();
  });

  it('does not offer to edit an announcement that was already sent', async () => {
    backend.GET.mockResolvedValue(reply(winterTyres));
    renderAs(publisher, <EditAnnouncement id="a-1" />);
    expect(await screen.findByText('This announcement was already sent')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open announcement' })).toHaveAttribute(
      'href',
      '/notifications/a-1',
    );
    expect(screen.queryByLabelText('Title')).not.toBeInTheDocument();
  });
});

describe('announcement page', () => {
  function serveSent() {
    backend.GET.mockImplementation(
      async (path: string, init: { params: { query?: { size?: number; status?: string[] } } }) => {
        if (path === '/api/v1/announcements/{announcementId}') return reply(winterTyres);
        if (path === '/api/v1/teams') return reply(page(teams));
        const query = init.params.query ?? {};
        if (query.size === 1) return reply(page([], query.status?.join() === 'WAITING' ? 1 : 24));
        return reply(page([tobias, lukas], 24));
      },
    );
  }

  it('shows the counts as the backend gives them and each recipient', async () => {
    serveSent();
    renderAs(publisher, <AnnouncementPage id="a-1" />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Winter tyre check' })).toBeInTheDocument();
    expect(
      screen.getByText(/Sent .* by Sabine Krüger · Crew 1, Crew 2 · read confirmation requested/),
    ).toBeInTheDocument();
    expect(await screen.findByText('1 device waiting')).toBeInTheDocument();
    expect(screen.getByText('2 teams')).toBeInTheDocument();
    expect(screen.getAllByText('of 24 recipients')).toHaveLength(2);
    expect(
      within(screen.getByRole('row', { name: /Tobias Schmitt/ })).getByText('Read · confirmed'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('row', { name: /Lukas Hoffmann/ })).getByText('Waiting for device'),
    ).toBeInTheDocument();
  });

  it('sends a reminder after asking', async () => {
    serveSent();
    backend.POST.mockResolvedValue(reply({ remindedCount: 21, remindedAt: '2026-11-30T10:00:00Z' }));
    const success = vi.spyOn(notify, 'success');
    const user = userEvent.setup();
    renderAs(publisher, <AnnouncementPage id="a-1" />);

    await user.click(await screen.findByRole('button', { name: 'Send reminder' }));
    const dialog = await screen.findByRole('dialog', { name: 'Send a reminder?' });
    expect(within(dialog).getByText(/not confirmed it yet/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Send reminder' }));

    await waitFor(() => expect(success).toHaveBeenCalledWith('Reminder sent to 21 employees'));
    expect(backend.POST).toHaveBeenCalledWith('/api/v1/announcements/{announcementId}/reminders', {
      params: { path: { announcementId: 'a-1' } },
    });
  });

  it('moves a scheduled announcement back to the drafts', async () => {
    backend.GET.mockResolvedValue(reply(scheduled));
    backend.POST.mockResolvedValue(reply({ ...scheduled, status: 'DRAFT', scheduledFor: undefined }));
    const user = userEvent.setup();
    renderAs(publisher, <AnnouncementPage id="a-3" />);

    expect(await screen.findByText(/Goes out/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Move to drafts' }));
    const dialog = await screen.findByRole('dialog', { name: 'Move to drafts?' });
    await user.click(within(dialog).getByRole('button', { name: 'Move to drafts' }));

    await waitFor(() =>
      expect(backend.POST).toHaveBeenCalledWith('/api/v1/announcements/{announcementId}/cancel', {
        params: { path: { announcementId: 'a-3' } },
      }),
    );
  });

  it('deletes a draft and shows a refusal with its reference', async () => {
    backend.GET.mockResolvedValue(reply(depotDraft));
    backend.DELETE.mockResolvedValueOnce(problem(500, 'INTERNAL_ERROR')).mockResolvedValueOnce(
      reply(undefined, 204),
    );
    const user = userEvent.setup();
    renderAs(publisher, <AnnouncementPage id="a-2" />);

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete this draft?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByText(/reference REF-9/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/notifications?view=drafts'));
  });
});
