import { createFormatter, type DateTimeFormatOptions } from 'next-intl';
import { AlbanianDateTimeFormat, installAlbanianDates, nativeDateTimeFormat } from './albanianDates';

// Node ships full ICU, so its own Albanian output is the reference the formatter must match exactly.
const native = nativeDateTimeFormat();

/** Every option set the dashboard formats dates with (and the date styles around them). */
const STYLES: DateTimeFormatOptions[] = [
  {},
  { dateStyle: 'full' },
  { dateStyle: 'long' },
  { dateStyle: 'medium' },
  { dateStyle: 'short' },
  { dateStyle: 'full', timeStyle: 'medium' },
  { dateStyle: 'full', timeStyle: 'short' },
  { dateStyle: 'medium', timeStyle: 'medium' },
  { dateStyle: 'medium', timeStyle: 'short' },
  { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' },
  { timeStyle: 'short' },
  { timeStyle: 'medium' },
  { day: 'numeric' },
  { day: 'numeric', month: 'short' },
  { day: 'numeric', month: 'long' },
  { day: 'numeric', month: 'short', year: 'numeric' },
  { day: 'numeric', month: 'numeric', year: 'numeric' },
  { month: 'long' },
  { month: 'short' },
  { month: 'long', year: 'numeric' },
  { year: 'numeric' },
  { weekday: 'long' },
  { weekday: 'short' },
  { weekday: 'narrow' },
  { weekday: 'short', day: 'numeric', month: 'short' },
  { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' },
  { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' },
  { hour: '2-digit', minute: '2-digit' },
  { hour: 'numeric', minute: '2-digit' },
  { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
  { hour: '2-digit', minute: '2-digit', hour12: false },
  { hour: '2-digit', minute: '2-digit', second: '2-digit' },
  { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' },
];

const INSTANTS = [
  '2026-11-27T09:05:07Z', // Friday morning
  '2026-01-04T00:05:00Z', // Sunday just after midnight (12 e paradites)
  '2026-03-29T12:30:00Z', // noon on the day Berlin moves to summer time
  '2026-07-15T23:59:59Z', // a late summer evening, the next day in Berlin
  '2027-02-01T15:00:00Z', // afternoon, single-digit day
].map((iso) => new Date(iso));

const ZONES = ['UTC', 'Europe/Berlin'];

const label = (options: Intl.DateTimeFormatOptions) => JSON.stringify(options);

describe('Albanian dates', () => {
  it.each(STYLES.map((options) => [label(options), options] as const))(
    'write %s exactly as Node ICU does',
    (_, options) => {
      for (const timeZone of ZONES) {
        for (const date of INSTANTS) {
          const ours = new AlbanianDateTimeFormat({ ...options, timeZone }, native);
          const icu = new native('sq', { ...options, timeZone });
          expect(ours.format(date)).toBe(icu.format(date));
          const named = (parts: Intl.DateTimeFormatPart[]) => parts.filter((part) => part.type !== 'literal');
          expect(named(ours.formatToParts(date))).toEqual(named(icu.formatToParts(date)));
        }
      }
    },
  );

  const RANGES: Intl.DateTimeFormatOptions[] = [
    { day: 'numeric' },
    { day: 'numeric', month: 'short' },
    { day: 'numeric', month: 'short', year: 'numeric' },
    { day: 'numeric', month: 'long', year: 'numeric' },
    { dateStyle: 'medium' },
    { dateStyle: 'long' },
    { month: 'long', year: 'numeric' },
    { year: 'numeric' },
    { weekday: 'short', day: 'numeric', month: 'short' },
  ];
  const PAIRS = [
    ['2026-11-27', '2026-11-27'], // one day
    ['2026-11-27', '2026-11-30'], // same month
    ['2026-11-27', '2026-12-03'], // next month
    ['2026-12-28', '2027-01-04'], // across the new year
  ].map(([from, to]) => [new Date(`${from}T10:00:00Z`), new Date(`${to}T10:00:00Z`)] as const);

  it.each(RANGES.map((options) => [label(options), options] as const))(
    'write ranges of %s exactly as Node ICU does',
    (_, options) => {
      for (const [from, to] of PAIRS) {
        const ours = new AlbanianDateTimeFormat({ ...options, timeZone: 'UTC' }, native);
        const icu = new native('sq', { ...options, timeZone: 'UTC' });
        expect(ours.formatRange(from, to)).toBe(icu.formatRange(from, to));
      }
    },
  );

  it('formats Albanian through next-intl in a runtime without Albanian data, as in Chromium', () => {
    const original = Intl.DateTimeFormat;
    // Chromium: no Albanian data, so 'sq' falls back to American English.
    const chromium = function DateTimeFormat(
      locales?: Intl.LocalesArgument,
      options?: Intl.DateTimeFormatOptions,
    ) {
      const albanian = String(Array.isArray(locales) ? locales[0] : locales).startsWith('sq');
      return new native(albanian ? 'en-US' : locales, options);
    } as unknown as typeof Intl.DateTimeFormat;
    Object.defineProperty(chromium, 'supportedLocalesOf', {
      value: (locales: string | string[]) =>
        native.supportedLocalesOf(locales).filter((tag) => !tag.startsWith('sq')),
    });
    Intl.DateTimeFormat = chromium;
    try {
      const date = new Date('2026-11-27T09:05:00Z');
      expect(Intl.DateTimeFormat.supportedLocalesOf('sq')).toEqual([]);
      expect(new Intl.DateTimeFormat('sq', { dateStyle: 'medium', timeZone: 'UTC' }).format(date)).toBe(
        'Nov 27, 2026',
      );

      installAlbanianDates();
      const format = createFormatter({ locale: 'sq', timeZone: 'UTC' });
      expect(
        format.dateTime(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
      ).toBe('pre, 27 nën 2026');
      expect(format.dateTime(date, { month: 'long', year: 'numeric' })).toBe('nëntor 2026');
      expect(format.dateTime(date, { dateStyle: 'medium', timeStyle: 'short' })).toBe(
        '27 nën 2026, 9:05 e paradites',
      );
      expect(
        format.dateTimeRange(date, new Date('2026-11-30T09:00:00Z'), {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
      ).toBe('27\u2009–\u200930 nën 2026');
      for (const options of STYLES) {
        expect(format.dateTime(date, options)).toBe(
          new native('sq', { timeZone: 'UTC', ...options }).format(date),
        );
      }
      // Other languages keep the runtime's own data.
      expect(createFormatter({ locale: 'de', timeZone: 'UTC' }).dateTime(date, { dateStyle: 'medium' })).toBe(
        new native('de', { dateStyle: 'medium', timeZone: 'UTC' }).format(date),
      );
    } finally {
      Intl.DateTimeFormat = original;
    }
  });

  it('leaves options it does not cover, such as time zone names, to the runtime', () => {
    installAlbanianDates();
    const offset = new Intl.DateTimeFormat('sq', { timeZone: 'Europe/Berlin', timeZoneName: 'shortOffset' })
      .formatToParts(new Date('2026-11-27T09:05:00Z'))
      .find((part) => part.type === 'timeZoneName')?.value;
    expect(offset).toBe('GMT+1');
  });

  it('installs once, however often it is called', () => {
    installAlbanianDates();
    const installed = Intl.DateTimeFormat;
    installAlbanianDates();
    expect(Intl.DateTimeFormat).toBe(installed);
    expect(nativeDateTimeFormat()).toBe(native);
  });
});
