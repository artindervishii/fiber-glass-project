import type { Correction, TimeValues } from './api';

/*
 * How a correction request is shown: the recorded and the requested values side by side. Only comparisons and
 * positions for display; the backend computes every total.
 */

export type ComparedField = 'start' | 'end' | 'break';

export interface ComparisonRow {
  field: ComparedField;
  /** Recorded by the app when the request was sent; absent when nothing was recorded. */
  recorded?: string | number;
  /** What the employee asks for; absent when the request leaves this value as it is. */
  requested?: string | number;
  changed: boolean;
}

function sameInstant(a: string | undefined, b: string | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  return new Date(a).getTime() === new Date(b).getTime();
}

/** Start, end and break: recorded, requested, and whether the request changes the value. */
export function comparisonRows(correction: Pick<Correction, 'original' | 'requested'>): ComparisonRow[] {
  const recorded: TimeValues = correction.original ?? {};
  const requested = correction.requested;
  return [
    {
      field: 'start',
      recorded: recorded.startAt,
      requested: requested.startAt,
      changed: requested.startAt !== undefined && !sameInstant(recorded.startAt, requested.startAt),
    },
    {
      field: 'end',
      recorded: recorded.endAt,
      requested: requested.endAt,
      changed: requested.endAt !== undefined && !sameInstant(recorded.endAt, requested.endAt),
    },
    {
      field: 'break',
      recorded: recorded.breakMinutes,
      requested: requested.breakMinutes,
      changed: requested.breakMinutes !== undefined && requested.breakMinutes !== recorded.breakMinutes,
    },
  ];
}

export interface TimelineSpan {
  /** Percent of the axis from the left. */
  left: number;
  width: number;
}

export interface Timeline {
  /** Whole hours shown under the bars, as instants. */
  ticks: string[];
  recorded?: TimelineSpan;
  /** The requested span, with recorded values where the request leaves them as they are. */
  requested?: TimelineSpan;
}

const HOUR = 3_600_000;

/**
 * Positions of the recorded and the requested working span on an hour axis, for the bars under the comparison.
 * Spans without both ends are left out. Purely visual: no durations are derived.
 */
export function timeline(correction: Pick<Correction, 'original' | 'requested'>): Timeline | undefined {
  const recorded = correction.original ?? {};
  const requestedStart = correction.requested.startAt ?? recorded.startAt;
  const requestedEnd = correction.requested.endAt ?? recorded.endAt;
  const spans = [
    [recorded.startAt, recorded.endAt],
    [requestedStart, requestedEnd],
  ] as const;
  const points = spans.flat().filter((value): value is string => value !== undefined);
  if (points.length < 2) return undefined;
  const times = points.map((value) => new Date(value).getTime());
  const axisStart = Math.floor(Math.min(...times) / HOUR) * HOUR - HOUR;
  const axisEnd = Math.ceil(Math.max(...times) / HOUR) * HOUR + HOUR;
  const length = axisEnd - axisStart;
  const position = (from: string | undefined, to: string | undefined): TimelineSpan | undefined => {
    if (!from || !to) return undefined;
    const start = new Date(from).getTime();
    const end = new Date(to).getTime();
    if (end <= start) return undefined;
    return { left: ((start - axisStart) / length) * 100, width: ((end - start) / length) * 100 };
  };
  const hours = Math.round(length / HOUR);
  const step = hours > 12 ? 4 : 2;
  const ticks: string[] = [];
  for (let at = axisStart; at <= axisEnd; at += step * HOUR) ticks.push(new Date(at).toISOString());
  return {
    ticks,
    recorded: position(recorded.startAt, recorded.endAt),
    requested: position(requestedStart, requestedEnd),
  };
}

/** The request after this one in the review queue, or the first one when this one is not in it. */
export function neighbours<T extends { id: string }>(queue: readonly T[], id: string) {
  const index = queue.findIndex((item) => item.id === id);
  if (index < 0) return { index: -1, previous: undefined, next: queue[0] };
  return { index, previous: queue[index - 1], next: queue[index + 1] };
}
