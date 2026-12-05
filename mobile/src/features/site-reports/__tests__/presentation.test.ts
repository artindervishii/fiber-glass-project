import { initI18n } from '@/i18n';

import { dayLabel, reportChip, reportDateText, reportDays } from '../presentation';

beforeAll(() => {
  initI18n('en');
});

describe('report days', () => {
  it('offers today and the 7 days before in the employee time zone', () => {
    // 23:30 UTC on 4 Dec is already 5 Dec in Berlin.
    const days = reportDays(new Date('2026-12-04T23:30:00Z'), 'Europe/Berlin');
    expect(days).toHaveLength(8);
    expect(days[0]).toBe('2026-12-05');
    expect(days[7]).toBe('2026-11-28');
  });

  it('names today and yesterday, and dates the rest', () => {
    expect(dayLabel('2026-12-05', '2026-12-05', 'en')).toBe('Today');
    expect(dayLabel('2026-12-04', '2026-12-05', 'en')).toBe('Yesterday');
    expect(dayLabel('2026-12-01', '2026-12-05', 'en')).toBe('Tue, 1 Dec');
    expect(reportDateText('2026-12-04', '2026-12-05', 'en')).toBe('Yesterday · Fri, 4 Dec');
  });
});

describe('reportChip', () => {
  it('shows each state with an icon and a label', () => {
    expect(reportChip('NOT_STARTED', 'en')).toMatchObject({ label: 'Not started', tone: 'neutral' });
    expect(reportChip('DRAFT', 'en')).toMatchObject({ label: 'Draft', tone: 'warning' });
    expect(reportChip('SUBMITTED', 'en')).toMatchObject({ label: 'Submitted', tone: 'success' });
  });
});
