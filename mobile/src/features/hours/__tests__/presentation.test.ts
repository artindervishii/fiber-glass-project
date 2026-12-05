import { initI18n, i18next } from '@/i18n';

import { countedMinutes, dayRowModel, isEmptyPeriod, percentOfTarget } from '../presentation';
import { timelineEntries } from '../timeline';
import { missingClockOutDay, summary, TZ, week48 } from './fixtures';

beforeAll(() => {
  initI18n('en');
});

const t = () => i18next.getFixedT('en', ['hours', 'leave'] as const);
const rows = () => week48().days.map((day) => dayRowModel(day, { t: t(), timeZone: TZ, language: 'en' }));

describe('dayRowModel (week list)', () => {
  it('shows recorded days with the server totals in the employee time zone', () => {
    const [monday] = rows();
    expect(monday).toMatchObject({
      weekday: 'Mon',
      day: '23',
      variant: 'full',
      range: '07:02 – 16:14',
      caption: 'Break 0:45',
      total: '8:27',
      totalTone: 'default',
    });
  });

  it('shows approved leave with the credited time', () => {
    expect(rows()[2]).toMatchObject({
      chip: expect.objectContaining({ label: 'Annual leave', tone: 'neutral' }),
      total: '8:00',
    });
  });

  it('marks a missing clock-out in red without a total', () => {
    expect(rows()[3]).toMatchObject({
      range: '07:05 – ––:––',
      chip: expect.objectContaining({ label: 'Missing clock-out', tone: 'danger' }),
      total: '–:––',
      totalTone: 'danger',
    });
  });

  it('shows today as running', () => {
    expect(rows()[4]).toMatchObject({
      today: true,
      range: '07:12 – now',
      caption: 'Today · working',
      total: '4:02',
    });
  });

  it('collapses weekends and holidays to one line', () => {
    expect(rows()[5]).toMatchObject({ variant: 'compact', weekday: 'Sat', caption: '28 Nov · Weekend' });
    const sq = dayRowModel(week48().days[5]!, {
      t: i18next.getFixedT('sq', ['hours', 'leave'] as const),
      language: 'sq',
    });
    expect(sq.caption).toBe('28 nëntor · Fundjavë');
    const holiday = dayRowModel(
      summary({
        date: '2026-11-18',
        kind: 'OFF',
        dayType: 'HOLIDAY',
        holidayName: 'Buß- und Bettag',
        targetMinutes: 0,
      }),
      { t: t(), timeZone: TZ, language: 'en' },
    );
    expect(holiday).toMatchObject({ variant: 'compact', caption: '18 Nov · Buß- und Bettag' });
  });

  it('keeps future days from being opened', () => {
    const future = dayRowModel(summary({ date: '2026-12-03', kind: 'FUTURE' }), { t: t(), language: 'en' });
    expect(future.pressable).toBe(false);
  });

  it('shows an open correction rather than the gap it fixes', () => {
    const row = dayRowModel(
      summary({ date: '2026-11-23', kind: 'OPEN', statuses: ['INCOMPLETE', 'CORRECTION_PENDING'] }),
      {
        t: t(),
        timeZone: TZ,
        language: 'en',
      },
    );
    expect(row.chip?.label).toBe('Correction pending');
  });

  it('prefers a pending correction chip over the break line', () => {
    const row = dayRowModel(
      summary({
        date: '2026-11-24',
        firstStartAt: '2026-11-24T05:58:00Z',
        lastEndAt: '2026-11-24T15:35:00Z',
        workedMinutes: 532,
        breakMinutes: 45,
        statuses: ['CORRECTION_PENDING'],
      }),
      { t: t(), timeZone: TZ, language: 'en' },
    );
    expect(row.chip?.label).toBe('Correction pending');
    expect(row.caption).toBeUndefined();
  });
});

describe('summary figures', () => {
  it('counts recorded plus credited leave against the target', () => {
    const week = week48();
    expect(countedMinutes(week)).toBe(1519);
    expect(percentOfTarget(countedMinutes(week), week.targetMinutes)).toBe(63);
    expect(percentOfTarget(0, 0)).toBe(0);
  });

  it('detects an empty week (nothing recorded or credited)', () => {
    const empty = week48().days.map((day) =>
      summary({ date: day.date, kind: 'FUTURE', dayType: day.dayType }),
    );
    expect(isEmptyPeriod(empty)).toBe(true);
    expect(isEmptyPeriod(week48().days)).toBe(false);
  });
});

describe('timelineEntries (day details)', () => {
  const tHours = () => i18next.getFixedT('en', 'hours');

  it('lists clock-in with address, breaks and the missing clock-out', () => {
    const entries = timelineEntries(missingClockOutDay(), { t: tHours(), timeZone: TZ });
    expect(entries.map((e) => [e.time, e.title, e.caption])).toEqual([
      ['07:05', 'Clock-in', 'Georg-Schumann-Straße 118, Leipzig'],
      ['12:10', 'Break · 0:45\u00a0h', '12:10 – 12:55'],
      ['––:––', 'Clock-out missing', 'No end time or location was saved'],
    ]);
  });

  it('rounds a break down to whole minutes like the server (1:33 is 0:01)', () => {
    const base = missingClockOutDay().sessions[0]!;
    const day = missingClockOutDay({
      sessions: [
        {
          ...base,
          breaks: [{ startedAt: '2026-12-01T10:06:38Z', endedAt: '2026-12-01T10:08:11Z' }],
        },
      ],
    });
    const entry = timelineEntries(day, { t: tHours(), timeZone: TZ }).find((e) => e.marker === 'break');
    expect(entry?.title).toBe('Break · 0:01\u00a0h');
  });

  it('names the rejected end time', () => {
    const entries = timelineEntries(missingClockOutDay(), {
      t: tHours(),
      timeZone: TZ,
      rejectedEndAt: '2026-11-26T15:20:00Z',
    });
    expect(entries[2]?.caption).toBe('Requested 16:20 · not approved');
  });

  it('never shows coordinates, only the address or why there is none', () => {
    const day = missingClockOutDay({
      sessions: [
        {
          ...missingClockOutDay().sessions[0]!,
          startLocation: { status: 'UNAVAILABLE' },
          stopLocation: { status: 'CAPTURED', latitude: 51.36, longitude: 12.37 },
          endedAt: '2026-11-26T15:00:00Z',
          flags: [],
        },
      ],
    });
    const captions = timelineEntries(day, { t: tHours(), timeZone: TZ }).map((e) => e.caption);
    expect(captions[0]).toBe('No location saved · flagged for review');
    expect(captions[2]).toBe('Location saved');
    expect(captions.join(' ')).not.toMatch(/51\.36|12\.37/);
  });
});
