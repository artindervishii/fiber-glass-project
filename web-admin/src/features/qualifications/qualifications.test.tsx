import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import type { Access } from '@/lib/auth/access';
import { AccessProvider } from '@/lib/auth/AccessProvider';
import { renderWithProviders } from '@/test/render';
import type { Qualification, QualificationType } from './api';
import { ComplianceCard } from './ComplianceCard';
import { QualificationsLayout } from './QualificationsLayout';
import { QualificationsOverview } from './QualificationsOverview';
import { QualificationTypes } from './QualificationTypes';
import { qualificationBody, suggestedExpiry, typeBody, typeValues } from './qualificationView';

const navigation = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  search: new URLSearchParams(),
  pathname: '/qualifications',
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: navigation.push, replace: navigation.replace, refresh: vi.fn() }),
  usePathname: () => navigation.pathname,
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

function problem(status: number, code: string, fieldErrors?: { field: string; code: string }[]) {
  const body = { type: 'about:blank', title: code, status, code, reference: 'REF-4', fieldErrors };
  return { data: undefined, error: body, response: new Response(null, { status }) };
}

function page<T>(items: T[], totalItems = items.length) {
  return { items, page: 0, size: 20, totalItems, totalPages: 1 };
}

const firstAid: QualificationType = {
  id: 'qt-1',
  name: 'First aider',
  defaultValidityMonths: 24,
  reminderDays: 30,
  active: true,
  inUse: true,
  version: 1,
};

const splicing: QualificationType = {
  id: 'qt-2',
  name: 'Fusion splicing',
  reminderDays: 30,
  active: true,
  inUse: false,
  version: 3,
};

const expired: Qualification = {
  id: 'q-1',
  employee: { id: 'e-1', displayName: 'Arben Krasniqi', employeeNumber: 'FG-2041' },
  type: { id: 'qt-1', name: 'First aider' },
  issuedOn: '2024-11-20',
  expiresOn: '2026-11-20',
  status: 'EXPIRED',
  daysUntilExpiry: -15,
  certificateNumber: 'EH-77812',
  createdAt: '2024-11-21T08:00:00Z',
  updatedAt: '2024-11-21T08:00:00Z',
  version: 1,
};

const expiring: Qualification = {
  ...expired,
  id: 'q-2',
  employee: { id: 'e-2', displayName: 'Lukas Hoffmann', employeeNumber: 'FG-0144' },
  expiresOn: '2026-12-17',
  status: 'EXPIRING_SOON',
  daysUntilExpiry: 12,
  certificateNumber: undefined,
  issuer: 'DRK Leipzig',
};

function access(permissions: Access['permissions']): Access {
  return { userId: 'u-1', employeeId: 'e-9', roles: ['HR'], canUseDashboard: true, permissions };
}

const hr = access([
  { code: 'qualifications.read', scope: 'ALL' },
  { code: 'qualifications.manage' },
  { code: 'briefings.read', scope: 'ALL' },
  { code: 'briefings.manage' },
  { code: 'employees.read', scope: 'ALL' },
]);
const supervisor = access([
  { code: 'qualifications.read', scope: 'TEAM' },
  { code: 'employees.read', scope: 'TEAM' },
]);
const employee = access([{ code: 'qualifications.read', scope: 'SELF' }]);

function renderAs(user: Access, ui: ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <AccessProvider access={user}>{ui}</AccessProvider>
    </QueryClientProvider>,
  );
}

/** The list endpoints the overview reads; anything else (teams) answers with an empty page. */
function serveOverview(records: Qualification[]) {
  backend.GET.mockImplementation(async (path: string) => {
    if (path === '/api/v1/qualifications/summary') {
      return reply({ valid: 41, expiringSoon: 3, expired: 2, employeesWithIssues: 4 });
    }
    if (path === '/api/v1/qualifications') return reply(page(records));
    if (path === '/api/v1/qualification-types') return reply([firstAid, splicing]);
    return reply(page([]));
  });
}

beforeEach(() => {
  backend.GET.mockReset();
  backend.POST.mockReset();
  backend.PUT.mockReset();
  backend.DELETE.mockReset();
  navigation.push.mockReset();
  navigation.replace.mockReset();
  navigation.search = new URLSearchParams();
  navigation.pathname = '/qualifications';
});

describe('qualification view', () => {
  it('suggests the expiry from the type validity only when both are known', () => {
    expect(suggestedExpiry('2026-03-15', 24)).toBe('2028-03-15');
    expect(suggestedExpiry('2026-03-15', undefined)).toBeUndefined();
    expect(suggestedExpiry(undefined, 24)).toBeUndefined();
  });

  it('leaves empty optional fields out of the request', () => {
    expect(
      qualificationBody(
        {
          employee: { id: 'e-1', name: 'Arben Krasniqi' },
          typeId: 'qt-1',
          issuedOn: '2026-03-15',
          expiresOn: undefined,
          certificateNumber: '  ',
          issuer: ' DRK Leipzig ',
          notes: '',
        },
        'doc-1',
        4,
      ),
    ).toEqual({
      typeId: 'qt-1',
      issuedOn: '2026-03-15',
      issuer: 'DRK Leipzig',
      documentId: 'doc-1',
      version: 4,
    });
  });

  it('sends a type without validity when the field is empty, with numbers as numbers', () => {
    const values = { ...typeValues(), name: ' Excavator operator ', reminderDays: '14' };
    expect(typeBody(values)).toEqual({ name: 'Excavator operator', reminderDays: 14, active: true });
    expect(typeBody({ ...values, defaultValidityMonths: '60' }, 2)).toMatchObject({
      defaultValidityMonths: 60,
      version: 2,
    });
  });
});

describe('qualifications overview', () => {
  it('shows the backend figures and each record with its status and days', async () => {
    serveOverview([expired, expiring]);
    renderAs(hr, <QualificationsOverview />);

    await screen.findByText('Arben Krasniqi');
    const table = screen.getByRole('table', { name: 'Qualifications' });
    const rows = within(table).getAllByRole('row');
    const [person, , , expiry, status] = within(rows[1]!).getAllByRole('cell');
    expect(within(person!).getByText('Arben Krasniqi')).toBeInTheDocument();
    // On phones the Qualification and Status columns are hidden, so the employee cell names both.
    expect(within(person!).getByText('First aider')).toBeInTheDocument();
    expect(within(person!).getByText('Expired')).toBeInTheDocument();
    expect(within(status!).getByText('Expired')).toBeInTheDocument();
    expect(within(expiry!).getByText('expired 15 days ago')).toBeInTheDocument();
    const second = within(rows[2]!).getAllByRole('cell');
    expect(within(second[4]!).getByText('Expiring soon')).toBeInTheDocument();
    expect(within(second[3]!).getByText('12 days left')).toBeInTheDocument();
    expect(screen.getByText('41')).toBeInTheDocument();
    expect(screen.getByText('Employees with issues')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
  });

  it('asks the backend for the status in the address, as the dashboard link sets it', async () => {
    navigation.search = new URLSearchParams('status=EXPIRED');
    serveOverview([expired]);
    renderAs(hr, <QualificationsOverview />);

    await screen.findByText('Arben Krasniqi');
    const listCall = backend.GET.mock.calls.find(([path]) => path === '/api/v1/qualifications');
    expect(listCall![1].params.query).toMatchObject({ status: 'EXPIRED', sort: ['expiresOn,asc'] });
  });

  it('offers no export or editing to a supervisor who may only read their team', async () => {
    serveOverview([expiring]);
    renderAs(supervisor, <QualificationsOverview />);

    await screen.findByText('Lukas Hoffmann');
    expect(screen.queryByRole('button', { name: 'Export' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Row actions' }));
    expect(await screen.findByRole('menuitem', { name: 'View' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('shows no permission to an employee with self access only', () => {
    renderAs(
      employee,
      <QualificationsLayout>
        <p>content</p>
      </QualificationsLayout>,
    );
    expect(screen.getByText(/does not include qualifications/)).toBeInTheDocument();
    expect(screen.queryByText('content')).not.toBeInTheDocument();
    expect(backend.GET).not.toHaveBeenCalled();
  });
});

describe('qualification types', () => {
  it('creates a type with its validity and the default reminder', async () => {
    backend.GET.mockResolvedValue(reply([firstAid]));
    backend.POST.mockResolvedValue(reply({ ...splicing, id: 'qt-9', name: 'Working at heights' }, 201));
    renderAs(hr, <QualificationTypes />);

    await screen.findByText('First aider');
    await userEvent.click(screen.getByRole('button', { name: 'Add type' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add qualification type' });
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Working at heights');
    await userEvent.type(within(dialog).getByLabelText('Standard validity', { exact: false }), '12');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add type' }));

    await waitFor(() =>
      expect(backend.POST).toHaveBeenCalledWith('/api/v1/qualification-types', {
        body: { name: 'Working at heights', defaultValidityMonths: 12, reminderDays: 30, active: true },
      }),
    );
  });

  it('says when the name is taken', async () => {
    backend.GET.mockResolvedValue(reply([firstAid]));
    backend.POST.mockResolvedValue(problem(409, 'CONFLICT', [{ field: 'name', code: 'DUPLICATE' }]));
    renderAs(hr, <QualificationTypes />);

    await screen.findByText('First aider');
    await userEvent.click(screen.getByRole('button', { name: 'Add type' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add qualification type' });
    await userEvent.type(within(dialog).getByLabelText('Name'), 'first aider');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add type' }));

    expect(await within(dialog).findByText('A type with this name already exists.')).toBeInTheDocument();
  });

  it('offers to deactivate a type in use instead of deleting it', async () => {
    backend.GET.mockResolvedValue(reply([firstAid, splicing]));
    renderAs(hr, <QualificationTypes />);

    await screen.findByText('First aider');
    const rows = within(screen.getByRole('table', { name: 'Types' })).getAllByRole('row');
    const inUse = rows.find((row) => within(row).queryByText('First aider'))!;
    await userEvent.click(within(inUse).getByRole('button', { name: 'Row actions' }));
    expect(await screen.findByRole('menuitem', { name: 'Deactivate' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('is for HR and administrators only', () => {
    renderAs(supervisor, <QualificationTypes />);
    expect(screen.getByText('Only HR and administrators manage qualification types.')).toBeInTheDocument();
  });
});

describe('compliance card', () => {
  const compliance = {
    qualificationsExpiringSoon: 3,
    qualificationsExpired: 2,
    briefingsOverdueRecipients: 5,
    briefingsOpen: 1,
  };

  it('links each figure to the filtered page', () => {
    renderAs(hr, <ComplianceCard compliance={compliance} />);
    expect(screen.getByRole('link', { name: /2 qualifications expired/ })).toHaveAttribute(
      'href',
      '/qualifications?status=EXPIRED',
    );
    expect(screen.getByRole('link', { name: /3 qualifications expiring soon/ })).toHaveAttribute(
      'href',
      '/qualifications?status=EXPIRING_SOON',
    );
    expect(screen.getByRole('link', { name: /5 briefing confirmations overdue/ })).toHaveAttribute(
      'href',
      '/safety-briefings?overdue=1',
    );
  });

  it('shows only the parts the backend sent', () => {
    renderAs(
      supervisor,
      <ComplianceCard compliance={{ qualificationsExpired: 0, qualificationsExpiringSoon: 1 }} />,
    );
    expect(screen.getByRole('link', { name: /No expired qualifications/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /1 qualification expiring soon/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /briefing/ })).not.toBeInTheDocument();
  });
});
