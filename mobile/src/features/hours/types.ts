import type { components } from '@/api';

type Schemas = components['schemas'];

export type TimesheetWeek = Schemas['TimesheetWeekResponse'];
export type TimesheetMonth = Schemas['TimesheetMonthResponse'];
export type TimesheetDay = Schemas['TimesheetDayResponse'];
export type TimesheetDaySummary = Schemas['TimesheetDaySummary'];
export type WorkSession = Schemas['WorkSessionResponse'];
export type BreakPeriod = Schemas['BreakPeriod'];
export type LocationInfo = Schemas['LocationResponse'];
export type CorrectionRef = Schemas['CorrectionRef'];

export type DayKind = TimesheetDaySummary['kind'];
export type DayStatus = TimesheetDaySummary['statuses'][number];
export type LeaveType = NonNullable<TimesheetDaySummary['leave']>['type'];
