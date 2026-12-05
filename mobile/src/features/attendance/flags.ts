import type { AttendanceRules, DerivedAttendance, LiveTotals } from './derive';

export type AttendanceFlag = 'BREAK_DUE' | 'OVERTIME' | 'NEAR_LIMIT' | 'LIMIT_CHECK';

export interface FlagState {
  flags: ReadonlySet<AttendanceFlag>;
  /** Which break rule is due (the 9-hour tier asks for the longer break). */
  breakRequiredMinutes?: number;
  breakDueAfterMinutes?: number;
  /** Seconds worked past today's target (0 when none). */
  overtimeSec: number;
  /** Seconds left until the daily limit (0 at or past it). */
  secondsToLimit: number;
}

const NONE: FlagState = { flags: new Set(), overtimeSec: 0, secondsToLimit: 0 };

/**
 * The overtime chip shows whole minutes, so it waits for the first one past the target: on a day with no
 * target it would otherwise read "+ 0:00 h" right after starting. When overtime begins (the target) is unchanged.
 */
const OVERTIME_SHOWN_FROM_SEC = 60;

/**
 * The flags of CLAUDE.md "Daily limit" / handoff 4, computed on the phone from the rules in the last
 * snapshot so they appear offline too. Every threshold comes from `rules`; nothing is assumed.
 */
export function computeFlags(derived: DerivedAttendance, totals: LiveTotals): FlagState {
  const rules = derived.rules;
  if (!rules || derived.state === 'NOT_WORKING' || !derived.session) return NONE;
  const flags = new Set<AttendanceFlag>();
  const workedMin = totals.workedTodaySec / 60;
  // Breaks and gaps between sessions both count, as on the server.
  const breakMin = totals.restTodaySec / 60;

  const due = dueBreakRule(rules, workedMin, breakMin);
  if (due && derived.state === 'WORKING') flags.add('BREAK_DUE');

  const overtimeSec = Math.max(0, totals.workedTodaySec - rules.overtimeAfterMinutes * 60);
  if (overtimeSec >= OVERTIME_SHOWN_FROM_SEC) flags.add('OVERTIME');

  const limitSec = rules.dailyLimitMinutes * 60;
  if (workedMin >= rules.dailyLimitMinutes) {
    if (!derived.session.limitConfirmed) flags.add('LIMIT_CHECK');
  } else if (workedMin >= rules.nearLimitMinutes) {
    flags.add('NEAR_LIMIT');
  }

  return {
    flags,
    ...(due ? { breakRequiredMinutes: due.required, breakDueAfterMinutes: due.after } : {}),
    overtimeSec,
    secondsToLimit: Math.max(0, limitSec - totals.workedTodaySec),
  };
}

/** The strictest break rule that is due: enough work done, not enough break taken. */
function dueBreakRule(
  rules: AttendanceRules,
  workedMin: number,
  breakMin: number,
): { after: number; required: number } | null {
  const tiers = [
    { after: rules.extendedBreakDueAfterMinutes, required: rules.extendedRequiredBreakMinutes },
    { after: rules.breakDueAfterMinutes, required: rules.requiredBreakMinutes },
  ];
  for (const tier of tiers) {
    if (tier.after > 0 && workedMin >= tier.after && breakMin < tier.required) return tier;
  }
  return null;
}

export type ReminderKind = 'breakDue' | 'longBreakDue' | 'nearLimit' | 'limitCheck';

export interface Reminder {
  kind: ReminderKind;
  /** When to fire, device clock (epoch ms). In the past when the reminder is already due. */
  atDeviceMs: number;
  /** Minutes in the text ("30-minute break", "30 minutes to the daily limit"). */
  minutes: number;
}

/**
 * Local notifications that still apply while working: they fire with the app closed. Recomputed on
 * every action (break pauses the clock, resume restarts it, stop clears them) and every minute.
 *
 * A reminder whose time has passed stays in the list as long as its reason holds (still working, break
 * still too short, limit not yet confirmed). Android may deliver it late, so it must not be cancelled
 * just because its time went by; `scheduleReminders` leaves such reminders as they are.
 */
export function activeReminders(derived: DerivedAttendance, totals: LiveTotals, nowMs: number): Reminder[] {
  const rules = derived.rules;
  if (!rules || derived.state !== 'WORKING' || !derived.session) return [];
  const worked = totals.workedTodaySec;
  const breakMin = totals.restTodaySec / 60;
  const at = (thresholdMin: number) => nowMs + (thresholdMin * 60 - worked) * 1000;
  const reminders: Reminder[] = [];

  const breakTiers: { kind: ReminderKind; after: number; required: number }[] = [
    { kind: 'breakDue', after: rules.breakDueAfterMinutes, required: rules.requiredBreakMinutes },
    {
      kind: 'longBreakDue',
      after: rules.extendedBreakDueAfterMinutes,
      required: rules.extendedRequiredBreakMinutes,
    },
  ];
  for (const tier of breakTiers) {
    if (tier.after > 0 && breakMin < tier.required) {
      reminders.push({ kind: tier.kind, atDeviceMs: at(tier.after), minutes: tier.required });
    }
  }
  if (rules.nearLimitMinutes < rules.dailyLimitMinutes && worked < rules.dailyLimitMinutes * 60) {
    reminders.push({
      kind: 'nearLimit',
      atDeviceMs: at(rules.nearLimitMinutes),
      minutes: rules.dailyLimitMinutes - rules.nearLimitMinutes,
    });
  }
  if (!derived.session.limitConfirmed) {
    reminders.push({
      kind: 'limitCheck',
      atDeviceMs: at(rules.dailyLimitMinutes),
      minutes: rules.dailyLimitMinutes,
    });
  }
  return reminders;
}
