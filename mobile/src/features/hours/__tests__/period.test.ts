import {
  canGoToNextMonth,
  canGoToNextWeek,
  isIsoDate,
  isPastPeriod,
  monthOf,
  monthOfWeek,
  shiftMonth,
  shiftWeek,
  weekOfMonth,
  weekStartOf,
} from '../period';

const today = new Date(2026, 10, 30); // Monday, 30 November 2026

describe('week navigation', () => {
  it('identifies a week by its Monday', () => {
    expect(weekStartOf(new Date(2026, 10, 27))).toBe('2026-11-23');
    expect(weekStartOf(new Date(2026, 10, 29))).toBe('2026-11-23'); // Sunday belongs to the same ISO week
    expect(weekStartOf(today)).toBe('2026-11-30');
  });

  it('moves across months and years', () => {
    expect(shiftWeek('2026-11-23', 1)).toBe('2026-11-30');
    expect(shiftWeek('2026-11-30', -1)).toBe('2026-11-23');
    expect(shiftWeek('2026-12-28', 1)).toBe('2027-01-04');
  });

  it('stops at the current week', () => {
    expect(canGoToNextWeek('2026-11-23', today)).toBe(true);
    expect(canGoToNextWeek('2026-11-30', today)).toBe(false);
  });
});

describe('month navigation', () => {
  it('moves across years and stops at the current month', () => {
    expect(monthOf(today)).toBe('2026-11');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(canGoToNextMonth('2026-10', today)).toBe(true);
    expect(canGoToNextMonth('2026-11', today)).toBe(false);
  });

  it('keeps the period in view when switching between week and month', () => {
    // 28 Dec 2026 – 3 Jan 2027: its Thursday is in January.
    expect(monthOfWeek('2026-12-28')).toBe('2026-12');
    expect(monthOfWeek('2025-12-29')).toBe('2026-01');
    expect(weekOfMonth('2026-11', today)).toBe('2026-11-30');
    expect(weekOfMonth('2026-09', today)).toBe('2026-08-31');
  });

  it('knows when a period is over', () => {
    expect(isPastPeriod('2026-11-29', today)).toBe(true);
    expect(isPastPeriod('2026-12-06', today)).toBe(false);
  });
});

describe('isIsoDate', () => {
  it.each([
    ['2026-11-26', true],
    ['2024-02-29', true],
    ['2026-02-29', false],
    ['2026-13-01', false],
    ['2026-00-10', false],
    ['26-11-2026', false],
    ['', false],
    [undefined, false],
  ])('%s → %s', (value, expected) => {
    expect(isIsoDate(value)).toBe(expected);
  });
});
