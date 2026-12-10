import { z } from 'zod';

/** 480 → "8:00", 570 → "9:30": how the settings pages write a length of working time. */
export function durationText(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

/** "8:00", "9:30" or "8" (whole hours) → minutes; undefined for anything else. */
export function parseDuration(text: string): number | undefined {
  const value = text.trim();
  const match = /^(\d{1,2})(?::([0-5]\d))?$/.exec(value);
  if (!match) return undefined;
  return Number(match[1]) * 60 + Number(match[2] ?? 0);
}

/** A whole number typed into a settings field; undefined when it is not one. */
export function parseWholeNumber(text: string): number | undefined {
  const value = text.trim();
  return /^\d{1,7}$/.test(value) ? Number(value) : undefined;
}

export interface RangeMessages {
  /** "Enter a whole number from {min} to {max}." */
  number: (min: number, max: number) => string;
  /** "Enter a time from {min} to {max}, as h:mm." */
  duration: (min: string, max: string) => string;
}

/** A text field holding a whole number within the backend's bounds; parses to the number. */
export function wholeNumber(messages: RangeMessages, min: number, max: number) {
  const message = messages.number(min, max);
  return z
    .string()
    .refine((text) => {
      const value = parseWholeNumber(text);
      return value !== undefined && value >= min && value <= max;
    }, message)
    .transform((text) => parseWholeNumber(text) ?? min);
}

/** A text field holding h:mm within the backend's bounds (in minutes); parses to minutes. */
export function duration(messages: RangeMessages, min: number, max: number) {
  const message = messages.duration(durationText(min), durationText(max));
  return z
    .string()
    .refine((text) => {
      const value = parseDuration(text);
      return value !== undefined && value >= min && value <= max;
    }, message)
    .transform((text) => parseDuration(text) ?? min);
}

export interface ShiftTimeMessages {
  /** "Enter a time such as 07:30." */
  time: string;
  /** "Enter both start and end, or leave both empty." */
  pair: string;
  /** "Start and end can't be the same." */
  differ: string;
}

const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * One weekday of a working schedule: the target (h:mm) and an optional start and end (HH:mm, the employee's local
 * time; an end before the start ends the next day). Times count only on working days, so a day set to 0:00 sends
 * none. Parses to the request's day without `dayOfWeek`.
 */
export function scheduleDay(range: RangeMessages, messages: ShiftTimeMessages) {
  return z
    .object({
      target: duration(range, 0, 1440),
      start: z.string().trim().default(''),
      end: z.string().trim().default(''),
    })
    .superRefine((day, ctx) => {
      if (day.target === 0) return;
      for (const key of ['start', 'end'] as const) {
        if (day[key] !== '' && !CLOCK_TIME.test(day[key])) {
          ctx.addIssue({ code: 'custom', path: [key], message: messages.time });
        }
      }
      if (day.start === '' && day.end !== '')
        ctx.addIssue({ code: 'custom', path: ['start'], message: messages.pair });
      if (day.end === '' && day.start !== '')
        ctx.addIssue({ code: 'custom', path: ['end'], message: messages.pair });
      if (day.start !== '' && day.start === day.end) {
        ctx.addIssue({ code: 'custom', path: ['end'], message: messages.differ });
      }
    })
    .transform((day): { targetMinutes: number; startTime?: string; endTime?: string } =>
      day.target > 0 && day.start !== '' && day.end !== ''
        ? { targetMinutes: day.target, startTime: day.start, endTime: day.end }
        : { targetMinutes: day.target },
    );
}
