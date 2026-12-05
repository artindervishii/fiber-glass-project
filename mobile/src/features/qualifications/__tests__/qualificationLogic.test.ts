import { initI18n } from '@/i18n';

import { expiryText, issuesCaption, sortQualifications } from '../presentation';
import type { QualificationResponse } from '../types';

beforeAll(() => {
  initI18n('en');
});

const record = (overrides: Partial<QualificationResponse>): QualificationResponse => ({
  id: 'r-1',
  employee: { id: 'emp-1', displayName: 'Arben Krasniqi', employeeNumber: 'FG-2041' },
  type: { id: 't-1', name: 'First aider' },
  issuedOn: '2025-01-10',
  status: 'VALID',
  createdAt: '2025-01-10T08:00:00Z',
  updatedAt: '2025-01-10T08:00:00Z',
  version: 0,
  ...overrides,
});

describe('sortQualifications', () => {
  it('lists expired, then expiring soon, then valid; earliest expiry first and no expiry last', () => {
    const sorted = sortQualifications([
      record({ id: 'valid-none', type: { id: 't', name: 'Fusion splicing' } }),
      record({ id: 'valid-late', expiresOn: '2029-01-01' }),
      record({ id: 'soon', status: 'EXPIRING_SOON', expiresOn: '2026-12-20' }),
      record({ id: 'expired', status: 'EXPIRED', expiresOn: '2026-11-01' }),
      record({ id: 'valid-early', expiresOn: '2027-06-01' }),
    ]);
    expect(sorted.map((item) => item.id)).toEqual([
      'expired',
      'soon',
      'valid-early',
      'valid-late',
      'valid-none',
    ]);
  });
});

describe('expiryText', () => {
  const today = new Date(2026, 11, 5);

  it('counts the days left with the server value first', () => {
    expect(
      expiryText(record({ expiresOn: '2026-12-20', daysUntilExpiry: 15 }), { language: 'en', today }),
    ).toEqual({
      date: 'Expires 20 December 2026',
      days: '15 days left',
    });
  });

  it('says how long ago it expired, today, or that there is no expiry', () => {
    expect(expiryText(record({ expiresOn: '2026-12-04' }), { language: 'en', today }).days).toBe('1 day ago');
    expect(expiryText(record({ expiresOn: '2026-12-05' }), { language: 'en', today }).days).toBe(
      'Expires today',
    );
    expect(expiryText(record({}), { language: 'en', today })).toEqual({ date: 'No expiry date' });
  });
});

describe('issuesCaption', () => {
  it('sums up what needs attention and stays quiet when everything is valid', () => {
    expect(
      issuesCaption(
        [
          record({ status: 'EXPIRED' }),
          record({ status: 'EXPIRING_SOON' }),
          record({ status: 'EXPIRING_SOON' }),
        ],
        'en',
      ),
    ).toBe('1 expired · 2 expire soon');
    expect(issuesCaption([record({})], 'en')).toBeNull();
  });
});
