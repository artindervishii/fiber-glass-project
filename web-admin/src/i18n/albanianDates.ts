/*
 * Albanian dates that do not depend on the runtime's locale data.
 *
 * Chromium ships no Albanian date data: `Intl.DateTimeFormat('sq')` falls back to American English
 * ("Nov 27, 2026"), while Node formats "27 nën 2026". Server and browser then disagree, and Albanian users on
 * Chrome read English-style dates. `installAlbanianDates()` sends every Albanian `Intl.DateTimeFormat` (the one
 * next-intl's formatter uses too) to the formatter below, on the server and in the browser alike, so both always
 * write the same text. Detecting support per runtime would not do: Node has the data and Chromium does not, so
 * each side would format differently.
 *
 * Names and patterns are CLDR's Albanian data, as in Node's ICU, for the styles the dashboard uses: days, short
 * and long dates, date ranges, month and year, weekdays and clock times (Albanian uses a 12-hour clock with
 * "e paradites"/"e pasdites" unless a caller asks for h23). Options outside that set (time zone names, eras)
 * still go to the runtime's own Intl.
 */

const MONTHS = {
  long: [
    'janar',
    'shkurt',
    'mars',
    'prill',
    'maj',
    'qershor',
    'korrik',
    'gusht',
    'shtator',
    'tetor',
    'nëntor',
    'dhjetor',
  ],
  short: ['jan', 'shk', 'mar', 'pri', 'maj', 'qer', 'korr', 'gush', 'sht', 'tet', 'nën', 'dhj'],
  narrow: ['j', 'sh', 'm', 'p', 'm', 'q', 'k', 'g', 'sh', 't', 'n', 'dh'],
} as const;

/** Sunday first, as `Date.getUTCDay()` counts. */
const WEEKDAYS = {
  long: ['e diel', 'e hënë', 'e martë', 'e mërkurë', 'e enjte', 'e premte', 'e shtunë'],
  short: ['die', 'hën', 'mar', 'mër', 'enj', 'pre', 'sht'],
  narrow: ['d', 'h', 'm', 'm', 'e', 'p', 'sh'],
} as const;

const DAY_PERIODS = ['e paradites', 'e pasdites'] as const;

/** CLDR's range separator: an en dash between thin spaces. */
const RANGE = '\u2009–\u2009';

type TextWidth = 'long' | 'short' | 'narrow';
type Digits = 'numeric' | '2-digit';

interface Fields {
  weekday?: TextWidth;
  day?: Digits;
  month?: Digits | TextWidth;
  year?: Digits;
  hour?: Digits;
  minute?: Digits;
  second?: Digits;
}

interface Resolved extends Fields {
  /** 12-hour clock with a day period, or 24-hour (h23, h24). */
  hourCycle: 'h11' | 'h12' | 'h23' | 'h24';
  timeZone?: string;
  /** Between the date and the time: " në " after a full or long date style, ", " otherwise. */
  dateTimeJoin: string;
}

/** Options this formatter handles; anything else is left to the runtime. */
const KNOWN_OPTIONS = new Set([
  'weekday',
  'day',
  'month',
  'year',
  'hour',
  'minute',
  'second',
  'hour12',
  'hourCycle',
  'timeZone',
  'dateStyle',
  'timeStyle',
  'localeMatcher',
  'formatMatcher',
  'calendar',
  'numberingSystem',
]);

const DATE_STYLES: Record<NonNullable<Intl.DateTimeFormatOptions['dateStyle']>, Fields> = {
  full: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  long: { day: 'numeric', month: 'long', year: 'numeric' },
  medium: { day: 'numeric', month: 'short', year: 'numeric' },
  short: { day: 'numeric', month: 'numeric', year: '2-digit' },
};

const TIME_STYLES: Partial<Record<NonNullable<Intl.DateTimeFormatOptions['timeStyle']>, Fields>> = {
  medium: { hour: 'numeric', minute: '2-digit', second: '2-digit' },
  short: { hour: 'numeric', minute: '2-digit' },
};

function supports(options: Intl.DateTimeFormatOptions | undefined): boolean {
  if (!options) return true;
  if (Object.keys(options).some((key) => !KNOWN_OPTIONS.has(key))) return false;
  if (options.calendar !== undefined && options.calendar !== 'gregory') return false;
  if (options.numberingSystem !== undefined && options.numberingSystem !== 'latn') return false;
  // Long and full time styles name the time zone.
  return options.timeStyle === undefined || options.timeStyle in TIME_STYLES;
}

function resolve(options: Intl.DateTimeFormatOptions = {}): Resolved {
  const fields: Fields = {
    ...(options.dateStyle ? DATE_STYLES[options.dateStyle] : {}),
    ...(options.timeStyle ? TIME_STYLES[options.timeStyle] : {}),
  };
  if (!options.dateStyle && !options.timeStyle) {
    for (const key of ['weekday', 'day', 'month', 'year', 'hour', 'minute', 'second'] as const) {
      const value = options[key];
      if (value !== undefined) Object.assign(fields, { [key]: value });
    }
    // No fields at all: the default numeric date ("27.11.2026").
    if (Object.keys(fields).length === 0) Object.assign(fields, DATE_STYLES.short, { year: 'numeric' });
  }
  const hourCycle =
    options.hour12 !== undefined ? (options.hour12 ? 'h12' : 'h23') : (options.hourCycle ?? 'h12');
  const longDate = options.dateStyle === 'full' || options.dateStyle === 'long';
  return { ...fields, hourCycle, timeZone: options.timeZone, dateTimeJoin: longDate ? ' në ' : ', ' };
}

interface WallClock {
  year: number;
  month: number;
  day: number;
  weekday: number;
  hour: number;
  minute: number;
  second: number;
}

const pad = (value: number) => String(value).padStart(2, '0');

type Part = Intl.DateTimeFormatPart;
const literal = (value: string): Part => ({ type: 'literal', value });

/**
 * Formats Albanian dates from CLDR's names and patterns. It covers what `Intl.DateTimeFormat` offers for the
 * supported options: `format`, `formatToParts`, `formatRange`, `formatRangeToParts` and `resolvedOptions`.
 */
export class AlbanianDateTimeFormat {
  readonly #options: Resolved;
  readonly #clock: Intl.DateTimeFormat;

  /** Whether these options can be formatted here (otherwise the runtime's Intl does it). */
  static supports = supports;

  constructor(options: Intl.DateTimeFormatOptions | undefined, native: typeof Intl.DateTimeFormat) {
    this.#options = resolve(options);
    // Wall-clock numbers in the requested time zone, from a locale every runtime has.
    this.#clock = new native('en-US', {
      timeZone: options?.timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hourCycle: 'h23',
    });
  }

  format(date?: Date | number): string {
    return this.formatToParts(date)
      .map((part) => part.value)
      .join('');
  }

  formatToParts(date?: Date | number): Part[] {
    return this.#parts(this.#wallClock(date), this.#options);
  }

  formatRange(start: Date | number, end: Date | number): string {
    return this.formatRangeToParts(start, end)
      .map((part) => part.value)
      .join('');
  }

  formatRangeToParts(
    start: Date | number,
    end: Date | number,
  ): (Part & { source: 'startRange' | 'endRange' | 'shared' })[] {
    const a = this.#wallClock(start);
    const b = this.#wallClock(end);
    const o = this.#options;
    const tag =
      (source: 'startRange' | 'endRange' | 'shared') =>
      (part: Part): Part & { source: typeof source } => ({ ...part, source });
    const whole = (fields: Fields) => [
      ...this.#parts(a, { ...o, ...fields }).map(tag('startRange')),
      { type: 'literal' as const, value: RANGE, source: 'shared' as const },
      ...this.#parts(b, { ...o, ...fields }).map(tag('endRange')),
    ];

    const timeShown = o.hour !== undefined || o.minute !== undefined || o.second !== undefined;
    const textMonth = o.month === 'long' || o.month === 'short' || o.month === 'narrow';
    const otherYear = a.year !== b.year;
    if (timeShown || o.weekday || (o.month !== undefined && !textMonth)) {
      // CLDR's fallback for everything else: both ends in full, unless they read the same; dates in different
      // years show them.
      const first = this.#parts(a, o);
      const same =
        first.map((p) => p.value).join('') ===
        this.#parts(b, o)
          .map((p) => p.value)
          .join('');
      if (same) return first.map(tag('shared'));
      return whole(otherYear && !timeShown && (o.day || o.month) ? { year: o.year ?? 'numeric' } : {});
    }
    if (o.day && !o.month && (otherYear || a.month !== b.month)) {
      // Days of different months name the month by number ("27.11 – 3.12").
      return whole({ month: 'numeric', ...(otherYear ? { year: o.year ?? 'numeric' } : {}) });
    }
    if (otherYear) {
      return o.year || o.month || o.day ? whole({ year: o.year ?? 'numeric' }) : whole({});
    }
    const differs =
      (o.month !== undefined && a.month !== b.month) || (o.day !== undefined && a.day !== b.day);
    if (!differs) return this.#parts(a, o).map(tag('shared'));

    // Same year: the part that differs is written twice, the rest once at the end ("27 – 30 nën 2026").
    const year = o.year ? [literal(' '), this.#year(a, o.year)] : [];
    const day = (w: WallClock): Part => ({
      type: 'day',
      value: o.day === '2-digit' ? pad(w.day) : String(w.day),
    });
    const month = (w: WallClock): Part => ({
      type: 'month',
      value: MONTHS[o.month as TextWidth][w.month - 1]!,
    });
    if (o.month !== undefined && a.month !== b.month) {
      const end = (w: WallClock) => (o.day ? [day(w), literal(' '), month(w)] : [month(w)]);
      return [
        ...end(a).map(tag('startRange')),
        { type: 'literal', value: RANGE, source: 'shared' },
        ...end(b).map(tag('endRange')),
        ...year.map(tag('shared')),
      ];
    }
    return [
      { ...day(a), source: 'startRange' },
      { type: 'literal', value: RANGE, source: 'shared' },
      { ...day(b), source: 'endRange' },
      ...(o.month ? [literal(' '), month(a)] : []).map(tag('shared')),
      ...year.map(tag('shared')),
    ];
  }

  resolvedOptions(): Intl.ResolvedDateTimeFormatOptions {
    const o = this.#options;
    const fields: Fields = {};
    for (const key of ['weekday', 'day', 'month', 'year', 'hour', 'minute', 'second'] as const) {
      if (o[key] !== undefined) Object.assign(fields, { [key]: o[key] });
    }
    return {
      locale: 'sq',
      calendar: 'gregory',
      numberingSystem: 'latn',
      timeZone: this.#clock.resolvedOptions().timeZone,
      ...fields,
      ...(o.hour === undefined
        ? {}
        : { hourCycle: o.hourCycle, hour12: o.hourCycle === 'h11' || o.hourCycle === 'h12' }),
    } as Intl.ResolvedDateTimeFormatOptions;
  }

  #wallClock(date: Date | number = Date.now()): WallClock {
    const time = typeof date === 'number' ? date : date.getTime();
    if (Number.isNaN(time)) throw new RangeError('Invalid time value');
    const parts = this.#clock.formatToParts(time);
    const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
    const year = value('year');
    const month = value('month');
    const day = value('day');
    return {
      year,
      month,
      day,
      weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
      hour: value('hour') % 24,
      minute: value('minute'),
      second: value('second'),
    };
  }

  #year(w: WallClock, style: Digits): Part {
    return { type: 'year', value: style === '2-digit' ? pad(w.year % 100) : String(w.year) };
  }

  #parts(w: WallClock, o: Resolved): Part[] {
    const date: Part[] = [];
    const textMonth = o.month === 'long' || o.month === 'short' || o.month === 'narrow';
    const day: Part | undefined = o.day && {
      type: 'day',
      value: o.day === '2-digit' ? pad(w.day) : String(w.day),
    };
    const month: Part | undefined =
      o.month &&
      (textMonth
        ? { type: 'month', value: MONTHS[o.month as TextWidth][w.month - 1]! }
        : { type: 'month', value: o.month === '2-digit' ? pad(w.month) : String(w.month) });
    const year = o.year && this.#year(w, o.year);
    // "27 nën 2026" with a named month, "27.11.2026" with a numeric one.
    const dated = [day, month, year].filter((part): part is Part => part !== undefined);
    dated.forEach((part, index) => {
      if (index > 0) date.push(literal(textMonth ? ' ' : '.'));
      date.push(part);
    });
    if (o.weekday) {
      const weekday: Part = { type: 'weekday', value: WEEKDAYS[o.weekday][w.weekday]! };
      date.unshift(...(dated.length > 0 ? [weekday, literal(', ')] : [weekday]));
    }

    const time: Part[] = [];
    const twelve = o.hourCycle === 'h11' || o.hourCycle === 'h12';
    if (o.hour) {
      const hour = twelve
        ? o.hourCycle === 'h11'
          ? w.hour % 12
          : w.hour % 12 || 12
        : o.hourCycle === 'h24' && w.hour === 0
          ? 24
          : w.hour;
      // Albanian writes the 24-hour clock with two digits ("09:05"), the 12-hour one as asked ("9:05").
      time.push({ type: 'hour', value: twelve && o.hour === 'numeric' ? String(hour) : pad(hour) });
    }
    if (o.minute) {
      if (time.length > 0) time.push(literal(':'));
      time.push({ type: 'minute', value: pad(w.minute) });
    }
    if (o.second) {
      if (time.length > 0) time.push(literal(':'));
      time.push({ type: 'second', value: pad(w.second) });
    }
    if (o.hour && twelve)
      time.push(literal(' '), { type: 'dayPeriod', value: DAY_PERIODS[w.hour < 12 ? 0 : 1] });

    if (date.length > 0 && time.length > 0) return [...date, literal(o.dateTimeJoin), ...time];
    return date.length > 0 ? date : time;
  }
}

const INSTALLED = Symbol.for('fiberglass-aa.albanian-dates');
type Patched = typeof Intl.DateTimeFormat & { [INSTALLED]?: typeof Intl.DateTimeFormat };

function isAlbanian(locales: Intl.LocalesArgument): boolean {
  const first = Array.isArray(locales) ? locales[0] : locales;
  if (first === undefined) return false;
  const tag = String(first).toLowerCase();
  return tag === 'sq' || tag.startsWith('sq-');
}

/** The runtime's own `Intl.DateTimeFormat`, also after `installAlbanianDates()`. */
export function nativeDateTimeFormat(): typeof Intl.DateTimeFormat {
  return (Intl.DateTimeFormat as Patched)[INSTALLED] ?? Intl.DateTimeFormat;
}

/**
 * Routes Albanian `Intl.DateTimeFormat` to `AlbanianDateTimeFormat`; every other locale, and Albanian options it
 * does not cover, keep the runtime's own. Safe to call more than once (the server's module graphs each call it).
 */
export function installAlbanianDates(): void {
  const current = Intl.DateTimeFormat as Patched;
  if (current[INSTALLED]) return;
  const native = current;
  const DateTimeFormat = function DateTimeFormat(
    locales?: Intl.LocalesArgument,
    options?: Intl.DateTimeFormatOptions,
  ): Intl.DateTimeFormat {
    return isAlbanian(locales) && AlbanianDateTimeFormat.supports(options)
      ? (new AlbanianDateTimeFormat(options, native) as unknown as Intl.DateTimeFormat)
      : new native(locales, options);
  } as unknown as Patched;
  Object.defineProperties(DateTimeFormat, {
    prototype: { value: native.prototype },
    supportedLocalesOf: { value: native.supportedLocalesOf.bind(native) },
    [INSTALLED]: { value: native },
  });
  Intl.DateTimeFormat = DateTimeFormat;
}
