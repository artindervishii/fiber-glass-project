import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { notify } from '@/components/feedback/Toaster';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import type { JobSite, Project, TeamAssignment } from './api';
import { NewProject } from './NewProject';
import { ProjectPage } from './ProjectPage';
import { ProjectsDirectory } from './ProjectsDirectory';
import {
  assignmentPhase,
  isLocated,
  parseCoordinate,
  siteAddress,
  sortAssignments,
  teamsAtSite,
} from './projectView';

/** Multi-step form flows type and click a lot; under a full parallel run they need more than the 5 s default. */
const LONG_FLOW_MS = 15_000;

const navigation = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: navigation.push, replace: navigation.replace, refresh: vi.fn() }),
  usePathname: () => '/projects',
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
  const body = { type: 'about:blank', title: code, status, code, reference: 'REF-7', fieldErrors };
  return { data: undefined, error: body, response: new Response(null, { status }) };
}

function page<T>(items: T[]) {
  return { items, page: 0, size: 20, totalItems: items.length, totalPages: 1 };
}

const gohlis: Project = {
  id: 'p-1',
  code: 'FG-P-2026-014',
  name: 'FTTH Leipzig-Gohlis',
  clientName: 'Saxonet Breitband GmbH',
  status: 'ACTIVE',
  startsOn: '2026-03-02',
  endsOn: '2026-12-18',
  jobSiteCount: 2,
  createdAt: '2026-03-01T08:00:00Z',
  updatedAt: '2026-11-19T08:00:00Z',
  version: 4,
};

const lot3: JobSite = {
  id: 's-3',
  name: 'Lot 3',
  addressLine: 'Georg-Schumann-Straße 118',
  postalCode: '04155',
  city: 'Leipzig',
  latitude: 51.3655,
  longitude: 12.356,
  active: true,
  project: { id: 'p-1', name: 'FTTH Leipzig-Gohlis' },
  createdAt: '2026-03-01T08:00:00Z',
  updatedAt: '2026-03-01T08:00:00Z',
  version: 1,
};

const lot1: JobSite = {
  ...lot3,
  id: 's-1',
  name: 'Lot 1',
  addressLine: 'Coppistraße 22',
  latitude: undefined,
  longitude: undefined,
  active: false,
};

const crew4: TeamAssignment = {
  id: 'a-4',
  project: { id: 'p-1', name: 'FTTH Leipzig-Gohlis' },
  team: { id: 't-4', name: 'Crew 4 · Splicing' },
  jobSite: { id: 's-3', name: 'Lot 3' },
  memberCount: 8,
  validFrom: '2026-03-02',
  createdAt: '2026-03-01T08:00:00Z',
  version: 0,
};

const crew6: TeamAssignment = {
  ...crew4,
  id: 'a-6',
  team: { id: 't-6', name: 'Crew 6 · Surface restoration' },
  jobSite: undefined,
  validFrom: '2027-01-11',
};

const teams = [
  { id: 't-2', name: 'Crew 2 · Trenching', active: true, memberCount: 8, supervisors: [] },
  { id: 't-5', name: 'Crew 5 · House connections', active: true, memberCount: 9, supervisors: [] },
];

function access(permissions: Access['permissions']): Access {
  return { userId: 'u-1', employeeId: 'e-9', roles: ['ADMIN'], canUseDashboard: true, permissions };
}

const manager = access([
  { code: 'projects.manage', scope: 'ALL' },
  { code: 'employees.read', scope: 'ALL' },
]);
const supervisor = access([{ code: 'employees.read', scope: 'TEAM' }]);
const employee = access([{ code: 'employees.read', scope: 'SELF' }]);

function renderAs(user: Access, ui: ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <AccessProvider access={user}>{ui}</AccessProvider>
    </QueryClientProvider>,
  );
}

/** The backend as the project page sees it. */
function serveProject(project: Project) {
  backend.GET.mockImplementation(async (path: string) => {
    if (path === '/api/v1/projects/{projectId}') return reply(project);
    if (path === '/api/v1/job-sites') return reply(page([lot1, lot3]));
    if (path === '/api/v1/projects/{projectId}/teams') return reply([crew6, crew4]);
    if (path === '/api/v1/employee-assignments') return reply(page([]));
    if (path === '/api/v1/teams') return reply(page(teams));
    if (path === '/api/v1/audit-events') return reply(page([]));
    throw new Error(`Unexpected GET ${path}`);
  });
}

beforeEach(() => {
  backend.GET.mockReset();
  backend.POST.mockReset();
  backend.PUT.mockReset();
  backend.DELETE.mockReset();
  navigation.push.mockReset();
  navigation.replace.mockReset();
});

describe('project view', () => {
  it('writes an address from the parts the site has', () => {
    expect(siteAddress(lot3)).toBe('Georg-Schumann-Straße 118, 04155 Leipzig');
    expect(siteAddress({ city: 'Borsdorf' })).toBe('Borsdorf');
    expect(siteAddress({})).toBeUndefined();
    expect(isLocated(lot3)).toBe(true);
    expect(isLocated(lot1)).toBe(false);
  });

  it('places assignments as current, upcoming or ended and finds the teams at a site', () => {
    const today = '2026-12-04';
    const ended = { ...crew4, id: 'a-1', validFrom: '2026-03-02', validTo: '2026-10-16' };
    expect(assignmentPhase(crew4, today)).toBe('current');
    expect(assignmentPhase(crew6, today)).toBe('upcoming');
    expect(assignmentPhase(ended, today)).toBe('ended');
    expect(teamsAtSite([crew4, crew6, ended], 's-3', today).map((a) => a.id)).toEqual(['a-4', 'a-6']);
    expect(teamsAtSite([crew4, crew6], 's-1', today).map((a) => a.id)).toEqual(['a-6']);
    expect(sortAssignments([ended, crew6, crew4], today).map((a) => a.id)).toEqual(['a-4', 'a-6', 'a-1']);
  });

  it('reads coordinates typed with a comma or a point', () => {
    expect(parseCoordinate('51,3397')).toBe(51.3397);
    expect(parseCoordinate(' -12.5 ')).toBe(-12.5);
    expect(parseCoordinate('')).toBeUndefined();
    expect(parseCoordinate('north')).toBeUndefined();
  });
});

describe('projects directory', () => {
  it('stays closed to accounts that only see themselves', () => {
    renderAs(employee, <ProjectsDirectory />);
    expect(screen.getByRole('heading', { name: /you do not have access/i })).toBeInTheDocument();
    expect(backend.GET).not.toHaveBeenCalled();
  });

  it('lists projects with their status counts and opens one', async () => {
    backend.GET.mockImplementation(
      async (_path: string, init: { params: { query: { size: number; status?: string } } }) => {
        const { size, status } = init.params.query;
        if (size === 1) return reply({ ...page([]), totalItems: status === 'ACTIVE' ? 3 : status ? 1 : 6 });
        return reply(page([gohlis]));
      },
    );
    const user = userEvent.setup();
    renderAs(manager, <ProjectsDirectory />);

    const row = await screen.findByRole('row', { name: /FTTH Leipzig-Gohlis/ });
    expect(within(row).getByText('FG-P-2026-014')).toBeInTheDocument();
    expect(within(row).getByText('Saxonet Breitband GmbH')).toBeInTheDocument();
    expect(within(row).getByText('Active')).toBeInTheDocument();
    expect(await screen.findByText('3 active · 1 planned · 1 completed')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /new project/i })).toHaveAttribute('href', '/projects/new');

    await user.click(within(row).getByText('FTTH Leipzig-Gohlis'));
    expect(navigation.push).toHaveBeenCalledWith('/projects/p-1');
  });

  it('lets supervisors read without the New project button', async () => {
    backend.GET.mockResolvedValue(reply(page([gohlis])));
    renderAs(supervisor, <ProjectsDirectory />);
    expect(await screen.findByRole('row', { name: /FTTH Leipzig-Gohlis/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /new project/i })).not.toBeInTheDocument();
  });
});

describe('new project', () => {
  function serveTeams() {
    backend.GET.mockImplementation(async (path: string) => {
      if (path === '/api/v1/teams') return reply(page(teams));
      throw new Error(`Unexpected GET ${path}`);
    });
  }

  it('checks the required fields and the coordinates before sending anything', async () => {
    serveTeams();
    const user = userEvent.setup();
    renderAs(manager, <NewProject />);
    await screen.findByText('Crew 2 · Trenching');

    await user.type(screen.getByLabelText('Latitude'), '51.34');
    await user.click(screen.getByRole('button', { name: 'Create project' }));

    expect(await screen.findByText('Check the highlighted fields.')).toBeInTheDocument();
    expect(screen.getAllByText('Enter a value.')).toHaveLength(3);
    expect(screen.getByText('Enter both latitude and longitude, or neither.')).toBeInTheDocument();
    expect(backend.POST).not.toHaveBeenCalled();
  });

  it(
    'creates the project, then its job site, then the chosen teams',
    async () => {
      serveTeams();
      const success = vi.spyOn(notify, 'success');
      const created = { ...gohlis, id: 'p-9', name: 'FTTH Borsdorf', code: 'FG-P-2026-031', jobSiteCount: 0 };
      backend.POST.mockImplementation(async (path: string, init: { body: Record<string, unknown> }) => {
        if (path === '/api/v1/projects') return reply(created, 201);
        if (path === '/api/v1/job-sites') return reply({ ...lot3, id: 's-9', name: init.body.name }, 201);
        return reply({ ...crew4, team: { id: init.body.teamId, name: 'Crew 2 · Trenching' } }, 201);
      });
      const user = userEvent.setup();
      renderAs(manager, <NewProject />);
      await screen.findByText('Crew 2 · Trenching');

      await user.type(screen.getByLabelText('Project name'), 'FTTH Borsdorf');
      await user.type(screen.getByLabelText('Reference'), 'FG-P-2026-031');
      await user.type(screen.getByLabelText(/^Client/), 'Saxonet Breitband GmbH');
      await user.type(screen.getByLabelText('Site name'), 'Lot 1 · Ortskern');
      await user.type(screen.getByLabelText('Latitude'), '51,3478');
      await user.type(screen.getByLabelText('Longitude'), '12.4542');
      await user.click(screen.getByRole('checkbox', { name: /Crew 2 · Trenching/ }));
      await user.click(screen.getByRole('button', { name: 'Create project' }));

      await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/projects'));
      expect(backend.POST.mock.calls.map(([path]) => path)).toEqual([
        '/api/v1/projects',
        '/api/v1/job-sites',
        '/api/v1/projects/{projectId}/teams',
      ]);
      expect(backend.POST.mock.calls[0]![1].body).toEqual({
        code: 'FG-P-2026-031',
        name: 'FTTH Borsdorf',
        clientName: 'Saxonet Breitband GmbH',
        status: 'ACTIVE',
      });
      expect(backend.POST.mock.calls[1]![1].body).toEqual({
        projectId: 'p-9',
        name: 'Lot 1 · Ortskern',
        latitude: 51.3478,
        longitude: 12.4542,
      });
      const team = backend.POST.mock.calls[2]![1];
      expect(team.params.path.projectId).toBe('p-9');
      expect(team.body.teamId).toBe('t-2');
      expect(team.body.validFrom).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(success).toHaveBeenCalledWith(
        'FTTH Borsdorf created · 1 job site · 1 team assigned',
        expect.objectContaining({ label: 'Open project' }),
      );
    },
    LONG_FLOW_MS,
  );

  it('marks a reference another project already uses', async () => {
    serveTeams();
    backend.POST.mockResolvedValue(problem(409, 'CONFLICT', [{ field: 'code', code: 'NOT_ALLOWED' }]));
    const user = userEvent.setup();
    renderAs(manager, <NewProject />);
    await screen.findByText('Crew 2 · Trenching');

    await user.type(screen.getByLabelText('Project name'), 'FTTH Borsdorf');
    await user.type(screen.getByLabelText('Reference'), 'FG-P-2026-014');
    await user.click(screen.getByRole('button', { name: 'Remove job site 1' }));
    await user.click(screen.getByRole('button', { name: 'Create project' }));

    expect(await screen.findByText('Another project already uses this reference.')).toBeInTheDocument();
    expect(backend.POST).toHaveBeenCalledTimes(1);
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it(
    'says what is missing when the project was made but a job site was refused',
    async () => {
      serveTeams();
      backend.POST.mockImplementation(async (path: string) =>
        path === '/api/v1/projects' ? reply({ ...gohlis, id: 'p-9' }, 201) : problem(500, 'INTERNAL_ERROR'),
      );
      const user = userEvent.setup();
      renderAs(manager, <NewProject />);
      await screen.findByText('Crew 2 · Trenching');

      await user.type(screen.getByLabelText('Project name'), 'FTTH Borsdorf');
      await user.type(screen.getByLabelText('Reference'), 'FG-P-2026-031');
      await user.type(screen.getByLabelText('Site name'), 'Lot 1');
      await user.click(screen.getByRole('button', { name: 'Create project' }));

      expect(await screen.findByText(/was created, but not everything was added/)).toBeInTheDocument();
      expect(screen.getByText(/Job site Lot 1:/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Create project' })).toBeDisabled();
      await user.click(screen.getByRole('button', { name: 'Open project' }));
      expect(navigation.push).toHaveBeenCalledWith('/projects/p-9');
    },
    LONG_FLOW_MS,
  );
});

describe('project page', () => {
  it('shows the job sites, the teams and the details', async () => {
    serveProject(gohlis);
    renderAs(manager, <ProjectPage id="p-1" />);

    expect(await screen.findByRole('heading', { name: 'FTTH Leipzig-Gohlis' })).toBeInTheDocument();
    const sites = await screen.findByRole('row', { name: /Lot 3/ });
    expect(within(sites).getByText('Georg-Schumann-Straße 118, 04155 Leipzig')).toBeInTheDocument();
    expect(within(sites).getByText(/Crew 4 · Splicing/)).toHaveTextContent('Crew 6 · Surface restoration');
    expect(within(screen.getByRole('row', { name: /Lot 1/ })).getByText('No pin')).toBeInTheDocument();
    expect(screen.getByText('Starts later')).toBeInTheDocument();
    expect(screen.getByText('Fri, 18 Dec 2026')).toBeInTheDocument();
  });

  it('opens the job site a link points at', async () => {
    serveProject(gohlis);
    renderAs(manager, <ProjectPage id="p-1" site="s-3" />);

    const drawer = await screen.findByRole('dialog', { name: 'Lot 3' });
    expect(within(drawer).getByText('51.3655 · 12.356')).toBeInTheDocument();
    expect(within(drawer).getByText('Crew 4 · Splicing')).toBeInTheDocument();
  });

  it('archives with the version it read and asks to reload when someone saved first', async () => {
    serveProject(gohlis);
    backend.PUT.mockResolvedValueOnce(problem(409, 'CONFLICT'));
    const user = userEvent.setup();
    renderAs(manager, <ProjectPage id="p-1" />);

    await user.click(await screen.findByRole('button', { name: 'More' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Archive project' }));
    const dialog = await screen.findByRole('dialog', { name: 'Archive FTTH Leipzig-Gohlis?' });
    await user.click(within(dialog).getByRole('button', { name: 'Archive project' }));

    expect(await screen.findByRole('dialog', { name: 'Project changed meanwhile' })).toBeInTheDocument();
    expect(backend.PUT).toHaveBeenCalledWith('/api/v1/projects/{projectId}', {
      params: { path: { projectId: 'p-1' } },
      body: expect.objectContaining({ status: 'ARCHIVED', version: 4, name: 'FTTH Leipzig-Gohlis' }),
    });
  });

  it('explains an overlapping team assignment at the date', async () => {
    serveProject(gohlis);
    backend.POST.mockResolvedValue(problem(409, 'CONFLICT'));
    const user = userEvent.setup();
    renderAs(manager, <ProjectPage id="p-1" />);

    const [assign] = await screen.findAllByRole('button', { name: 'Assign team' });
    await user.click(assign!);
    const dialog = await screen.findByRole('dialog', { name: 'Assign team' });
    await user.click(within(dialog).getByRole('combobox', { name: 'Team' }));
    await user.click(await screen.findByRole('option', { name: 'Crew 2 · Trenching' }));
    await user.click(within(dialog).getByRole('button', { name: 'Assign team' }));

    expect(
      await within(dialog).findByText(
        'This team is already assigned to the project for part of this period.',
      ),
    ).toBeInTheDocument();
    expect(backend.POST.mock.calls[0]![1].body).toEqual(expect.objectContaining({ teamId: 't-2' }));
  });

  it('shows an archived project read-only with a way back', async () => {
    serveProject({ ...gohlis, status: 'ARCHIVED' });
    renderAs(manager, <ProjectPage id="p-1" />);

    expect(await screen.findByText('This project is archived')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restore' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Assign team' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });
});
