import { buildMonthGrid, nextRange } from '../DateRangeSheet';

const day = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y ?? 0, (m ?? 1) - 1, d);
};

describe('buildMonthGrid', () => {
  it('starts weeks on Monday and leaves days of other months empty', () => {
    const weeks = buildMonthGrid(day('2026-12-01'));
    // 1 December 2026 is a Tuesday.
    expect(weeks[0]?.[0]).toBeNull();
    expect(weeks[0]?.[1]?.getDate()).toBe(1);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    // 31 December is a Thursday: the last week ends with three empty cells.
    expect(weeks.at(-1)?.slice(4)).toEqual([null, null, null]);
  });
});

describe('nextRange', () => {
  it('starts a range, closes it, then starts over', () => {
    const first = nextRange({ from: null, to: null }, day('2026-12-14'));
    expect(first).toEqual({ from: day('2026-12-14'), to: null });
    const second = nextRange(first, day('2026-12-18'));
    expect(second).toEqual({ from: day('2026-12-14'), to: day('2026-12-18') });
    expect(nextRange(second, day('2026-12-21'))).toEqual({ from: day('2026-12-21'), to: null });
  });

  it('moves the start when the second tap is earlier', () => {
    expect(nextRange({ from: day('2026-12-14'), to: null }, day('2026-12-10'))).toEqual({
      from: day('2026-12-10'),
      to: null,
    });
  });

  it('allows a single day', () => {
    expect(nextRange({ from: day('2026-12-14'), to: null }, day('2026-12-14'))).toEqual({
      from: day('2026-12-14'),
      to: day('2026-12-14'),
    });
  });
});
