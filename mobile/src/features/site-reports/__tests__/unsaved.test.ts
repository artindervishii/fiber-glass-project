import { useLogoutWarningsStore } from '@/features/auth/logoutWarnings';
import { initI18n } from '@/i18n';
import { setDatabaseForTests } from '@/offline/db';
import { createMemoryDatabase } from '@/offline/__tests__/memoryDb';

import type { SiteReportForm } from '../form';
import {
  clearUnsaved,
  readUnsaved,
  registerSiteReportCleanup,
  unsavedReportIds,
  writeUnsaved,
} from '../unsaved';

type SignedOut = (event: { userId: string | null; reason: 'loggedOut' | 'expired' }) => void;
type SignedIn = (user: { id: string }) => void;
const mockSignedOut: SignedOut[] = [];
const mockSignedIn: SignedIn[] = [];

jest.mock('@/features/auth', () => ({
  ...jest.requireActual('@/features/auth'),
  onSignedOut: (listener: SignedOut) => mockSignedOut.push(listener),
  onSignedIn: (listener: SignedIn) => mockSignedIn.push(listener),
}));

const form = (workPerformed: string): SiteReportForm => ({
  condition: 'RAIN',
  temperature: '3',
  workPerformed,
  quantities: [],
  obstructions: '',
  incidents: '',
  notes: '',
});

let db: ReturnType<typeof createMemoryDatabase>;

beforeAll(() => {
  initI18n('en');
  registerSiteReportCleanup();
});
beforeEach(() => {
  db = createMemoryDatabase();
  setDatabaseForTests(db);
  useLogoutWarningsStore.setState({ warnings: {} });
});
afterEach(() => {
  setDatabaseForTests(null);
  db.close();
});

const warning = () => useLogoutWarningsStore.getState().warnings.siteReports;

describe('unsaved report text', () => {
  it('belongs to the user who typed it', () => {
    writeUnsaved('user-a', 'report-1', { form: form('Cable pulled'), baseVersion: 3, changedAtMs: 1 });
    expect(readUnsaved('user-a', 'report-1')?.form.workPerformed).toBe('Cable pulled');
    expect(readUnsaved('user-b', 'report-1')).toBeNull();
    expect(unsavedReportIds('user-b')).toEqual([]);
  });

  it('warns before logging out while text is only on the phone, and stops once it is saved', () => {
    writeUnsaved('user-a', 'report-1', { form: form('A'), baseVersion: 1, changedAtMs: 1 });
    writeUnsaved('user-a', 'report-2', { form: form('B'), baseVersion: 1, changedAtMs: 1 });
    expect(warning()).toContain('2\u00a0site reports');
    clearUnsaved('user-a', 'report-1');
    expect(warning()).toContain('1\u00a0site report ');
    clearUnsaved('user-a', 'report-2');
    expect(warning()).toBeUndefined();
  });

  it('is deleted when the user logs out, but kept when the session only expired', () => {
    writeUnsaved('user-a', 'report-1', { form: form('A'), baseVersion: 1, changedAtMs: 1 });
    writeUnsaved('user-b', 'report-9', { form: form('B'), baseVersion: 1, changedAtMs: 1 });

    mockSignedOut.forEach((listener) => listener({ userId: 'user-a', reason: 'expired' }));
    expect(unsavedReportIds('user-a')).toEqual(['report-1']);
    expect(warning()).toBeUndefined();

    mockSignedIn.forEach((listener) => listener({ id: 'user-a' }));
    expect(warning()).toContain('1\u00a0site report ');

    mockSignedOut.forEach((listener) => listener({ userId: 'user-a', reason: 'loggedOut' }));
    expect(unsavedReportIds('user-a')).toEqual([]);
    expect(unsavedReportIds('user-b')).toEqual(['report-9']);
  });
});
