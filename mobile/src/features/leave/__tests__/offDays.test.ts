import { offDaysOf } from '../offDays';

describe('off days for the date sheet', () => {
  it('greys out schedule days off and public holidays, as the month timesheet marks them', () => {
    const days = [
      { date: '2026-12-18', dayType: 'WORKDAY' as const },
      { date: '2026-12-19', dayType: 'WEEKEND' as const },
      { date: '2026-12-20', dayType: 'WEEKEND' as const },
      { date: '2026-12-24', dayType: 'WORKDAY' as const },
      { date: '2026-12-25', dayType: 'HOLIDAY' as const },
    ];
    expect([...offDaysOf(days)]).toEqual(['2026-12-19', '2026-12-20', '2026-12-25']);
  });

  it('follows the schedule rather than the weekday: a four-day week makes Friday a day off', () => {
    const days = [
      { date: '2026-12-17', dayType: 'WORKDAY' as const },
      { date: '2026-12-18', dayType: 'WEEKEND' as const },
    ];
    expect(offDaysOf(days).has('2026-12-18')).toBe(true);
    expect(offDaysOf(days).has('2026-12-17')).toBe(false);
  });
});
