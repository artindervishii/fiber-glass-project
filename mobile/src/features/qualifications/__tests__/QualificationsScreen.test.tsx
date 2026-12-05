import { fireEvent, screen, within } from '@testing-library/react-native';

import { installFetch, jsonResponse } from '@/api/__tests__/testServer';
import { useSessionStore } from '@/features/auth';
import { openProtectedFile } from '@/features/briefings/protectedFile';
import { clearTestClients, freezeToday, renderScreen } from '@/features/hours/__tests__/renderScreen';

import { QualificationsScreen } from '../QualificationsScreen';
import type { QualificationResponse } from '../types';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
}));
jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
}));
jest.mock('@/features/briefings/protectedFile', () => ({
  openProtectedFile: jest.fn(async () => undefined),
  clearViewedFiles: jest.fn(),
}));

const record = (overrides: Partial<QualificationResponse>): QualificationResponse => ({
  id: 'r-valid',
  employee: { id: 'emp-1', displayName: 'Arben Krasniqi', employeeNumber: 'FG-2041' },
  type: { id: 't-1', name: 'Fusion splicing' },
  issuedOn: '2024-03-01',
  status: 'VALID',
  createdAt: '2024-03-01T08:00:00Z',
  updatedAt: '2024-03-01T08:00:00Z',
  version: 0,
  ...overrides,
});

beforeEach(() => {
  freezeToday(new Date(2026, 11, 5, 9, 0));
  useSessionStore.setState({
    status: 'signedIn',
    user: { id: 'user-1', displayName: 'Arben', language: 'en' },
  });
});
afterEach(() => {
  clearTestClients();
  jest.useRealTimers();
});

describe('qualifications', () => {
  it('lists expired first with status labels and days in numbers, under the office note', async () => {
    installFetch({
      'GET /api/v1/me/qualifications': () =>
        jsonResponse(200, {
          items: [
            record({}),
            record({
              id: 'r-soon',
              type: { id: 't-2', name: 'First aider' },
              status: 'EXPIRING_SOON',
              expiresOn: '2026-12-20',
              daysUntilExpiry: 15,
            }),
            record({
              id: 'r-expired',
              type: { id: 't-3', name: 'Working at heights' },
              status: 'EXPIRED',
              expiresOn: '2026-11-01',
              daysUntilExpiry: -34,
            }),
          ],
        }),
    });
    await renderScreen(<QualificationsScreen />);
    const list = await screen.findByTestId('qualifications-list');
    const names = within(list)
      .getAllByText(/Working at heights|First aider|Fusion splicing/)
      .map((node) => node.props.children as string);
    expect(names).toEqual(['Working at heights', 'First aider', 'Fusion splicing']);
    expect(screen.getByTestId('qualifications-office-note')).toBeTruthy();
    expect(within(screen.getByTestId('qualification-r-expired-status')).getByText('Expired')).toBeTruthy();
    expect(screen.getByTestId('qualification-r-soon-days').props.children).toBe('15\u00a0days left');
  });

  it('opens the record from a notification and the certificate through the protected endpoint', async () => {
    installFetch({
      'GET /api/v1/me/qualifications': () =>
        jsonResponse(200, {
          items: [record({ certificateNumber: 'FS-2291', issuer: 'BZB Leipzig', documentId: 'doc-1' })],
        }),
    });
    await renderScreen(<QualificationsScreen openId="r-valid" />);
    expect(await screen.findByText('FS-2291')).toBeTruthy();
    await fireEvent.press(screen.getByText('Open certificate'));
    expect(openProtectedFile).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/api/v1/documents/doc-1/content' }),
    );
  });

  it('says so when nothing is recorded', async () => {
    installFetch({ 'GET /api/v1/me/qualifications': () => jsonResponse(200, { items: [] }) });
    await renderScreen(<QualificationsScreen />);
    expect(await screen.findByTestId('qualifications-empty')).toBeTruthy();
  });
});
