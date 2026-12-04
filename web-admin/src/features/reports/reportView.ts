import type {
  ApprovalWeek,
  ApprovalWeeks,
  ExportRequest,
  ReportApproval,
  ReportDefinition,
  ReportFormat,
  ReportKey,
  ReportParameters,
  SchedulePeriod,
  TemplateRequest,
} from './api';

/*
 * The report settings the configure page edits, the preview shows and an export or template saves. They travel
 * in the address (so a preview can be linked and "Change settings" comes back to the same choices) and are sent
 * to the backend as they are: the backend checks them and computes every figure.
 */

export const REPORT_KEYS: readonly ReportKey[] = [
  'TIMESHEET_SUMMARY',
  'ATTENDANCE_SESSIONS',
  'LEAVE_REQUESTS',
  'LEAVE_BALANCES',
  'WORKING_HOURS',
  'OVERTIME',
  'BREAK_DURATIONS',
  'MONTHLY_TIMESHEETS',
  'ABSENCES',
  'TEAM_HOURS',
  'PROJECT_HOURS',
  'PAYROLL_PREPARATION',
];

export const FORMATS: readonly ReportFormat[] = ['XLSX', 'CSV', 'PDF'];
export const APPROVALS: readonly ReportApproval[] = ['APPROVED_ONLY', 'APPROVED_AND_WAITING', 'ALL_RECORDED'];

/** `MONTHLY_TIMESHEETS` is at `/reports/monthly-timesheets`. */
export function slugOf(key: ReportKey): string {
  return key.toLowerCase().replaceAll('_', '-');
}

export function keyOf(slug: string): ReportKey | undefined {
  return REPORT_KEYS.find((key) => slugOf(key) === slug);
}

export interface ReportSettings {
  report: ReportKey;
  parameters: ReportParameters;
  /** Column keys in file order; absent means all columns. */
  columns?: string[];
  format: ReportFormat;
  includeTotals: boolean;
  /** The saved template these settings were opened from. */
  template?: string;
}

export type PeriodKind = 'RANGE' | 'OPTIONAL_RANGE' | 'YEAR' | 'NONE';

/** How a report takes its period: a required or optional day range, a year, or none. */
export function periodKind(definition: Pick<ReportDefinition, 'parameters'>): PeriodKind {
  const from = definition.parameters.find((parameter) => parameter.name === 'from');
  if (from) return from.required ? 'RANGE' : 'OPTIONAL_RANGE';
  if (definition.parameters.some((parameter) => parameter.name === 'year')) return 'YEAR';
  return 'NONE';
}

export function hasParameter(definition: Pick<ReportDefinition, 'parameters'>, name: string): boolean {
  return definition.parameters.some((parameter) => parameter.name === name);
}

export function enumValues(definition: Pick<ReportDefinition, 'parameters'>, name: string): string[] {
  return definition.parameters.find((parameter) => parameter.name === name)?.allowedValues ?? [];
}

export type PeriodPreset = 'THIS_MONTH' | 'LAST_MONTH' | 'THIS_QUARTER' | 'CUSTOM' | 'ANY';
export const RANGE_PRESETS: readonly PeriodPreset[] = ['THIS_MONTH', 'LAST_MONTH', 'THIS_QUARTER', 'CUSTOM'];

const iso = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);

/** The calendar days a period button stands for, from today's date in the viewer's time zone. */
export function presetRange(preset: PeriodPreset, today: string): { from: string; to: string } | undefined {
  const [year = 1970, month = 1] = today.split('-').map(Number);
  const m = month - 1;
  switch (preset) {
    case 'THIS_MONTH':
      return { from: iso(year, m, 1), to: iso(year, m + 1, 0) };
    case 'LAST_MONTH':
      return { from: iso(year, m - 1, 1), to: iso(year, m, 0) };
    case 'THIS_QUARTER': {
      const first = Math.floor(m / 3) * 3;
      return { from: iso(year, first, 1), to: iso(year, first + 3, 0) };
    }
    default:
      return undefined;
  }
}

/** Which period button a day range matches. */
export function presetOf(from: string | undefined, to: string | undefined, today: string): PeriodPreset {
  if (!from && !to) return 'ANY';
  for (const preset of ['THIS_MONTH', 'LAST_MONTH', 'THIS_QUARTER'] as const) {
    const range = presetRange(preset, today);
    if (range?.from === from && range?.to === to) return preset;
  }
  return 'CUSTOM';
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Query = Record<string, string | string[] | undefined>;

function one(query: Query, name: string): string | undefined {
  const value = query[name];
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/**
 * The settings in an address, limited to what the report accepts. Missing required values get the page's
 * defaults: this month (last month for the reports with an approval option), this year, every column, the first
 * format the report offers (Excel when it has it).
 */
export function settingsFromQuery(definition: ReportDefinition, query: Query, today: string): ReportSettings {
  const parameters: ReportParameters = {};
  const kind = periodKind(definition);
  const from = one(query, 'from');
  const to = one(query, 'to');
  if (kind === 'RANGE' || kind === 'OPTIONAL_RANGE') {
    if (from && to && DATE.test(from) && DATE.test(to)) {
      parameters.from = from;
      parameters.to = to;
    } else if (kind === 'RANGE') {
      // Timesheets for payroll are exported for a finished month; other reports start with this month.
      Object.assign(
        parameters,
        presetRange(hasParameter(definition, 'approval') ? 'LAST_MONTH' : 'THIS_MONTH', today),
      );
    }
  }
  if (kind === 'YEAR') {
    const year = Number(one(query, 'year'));
    parameters.year =
      Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : Number(today.slice(0, 4));
  }
  for (const name of ['teamId', 'employeeId', 'projectId'] as const) {
    const value = one(query, name);
    if (value && UUID.test(value) && hasParameter(definition, name)) parameters[name] = value;
  }
  const search = one(query, 'search');
  if (search && hasParameter(definition, 'search')) parameters.search = search.slice(0, 100);
  const active = one(query, 'active');
  if ((active === 'true' || active === 'false') && hasParameter(definition, 'active')) {
    parameters.active = active === 'true';
  }
  const approval = one(query, 'approval');
  if (approval && enumValues(definition, 'approval').includes(approval)) {
    parameters.approval = approval as ReportApproval;
  } else if (hasParameter(definition, 'approval')) {
    parameters.approval = (definition.parameters.find((p) => p.name === 'approval')?.defaultValue ??
      'APPROVED_ONLY') as ReportApproval;
  }
  const leaveStatus = one(query, 'leaveStatus');
  if (leaveStatus && enumValues(definition, 'leaveStatus').includes(leaveStatus)) {
    parameters.leaveStatus = leaveStatus as ReportParameters['leaveStatus'];
  }
  const leaveType = one(query, 'leaveType');
  if (leaveType && enumValues(definition, 'leaveType').includes(leaveType)) {
    parameters.leaveType = leaveType as ReportParameters['leaveType'];
  }

  const known = new Set(definition.columns.map((column) => column.key));
  const chosen = (one(query, 'columns') ?? '').split(',').filter((key) => known.has(key));
  const unique = [...new Set(chosen)];
  const columns = unique.length > 0 && unique.length < known.size ? unique : undefined;

  const asked = one(query, 'format') as ReportFormat | undefined;
  const format =
    asked && definition.formats.includes(asked)
      ? asked
      : (FORMATS.find((candidate) => definition.formats.includes(candidate)) ?? 'XLSX');
  const template = one(query, 'template');
  return {
    report: definition.key,
    parameters,
    ...(columns ? { columns } : {}),
    format,
    includeTotals: one(query, 'totals') === '1',
    ...(template && UUID.test(template) ? { template } : {}),
  };
}

/** The address query of settings (without the report, which is the path). */
export function settingsQuery(settings: ReportSettings): string {
  const query = new URLSearchParams();
  const p = settings.parameters;
  if (p.from) query.set('from', p.from);
  if (p.to) query.set('to', p.to);
  if (p.year !== undefined) query.set('year', String(p.year));
  if (p.teamId) query.set('teamId', p.teamId);
  if (p.employeeId) query.set('employeeId', p.employeeId);
  if (p.projectId) query.set('projectId', p.projectId);
  if (p.search) query.set('search', p.search);
  if (p.active !== undefined) query.set('active', String(p.active));
  if (p.approval) query.set('approval', p.approval);
  if (p.leaveStatus) query.set('leaveStatus', p.leaveStatus);
  if (p.leaveType) query.set('leaveType', p.leaveType);
  if (settings.columns) query.set('columns', settings.columns.join(','));
  query.set('format', settings.format);
  if (settings.includeTotals) query.set('totals', '1');
  if (settings.template) query.set('template', settings.template);
  return query.toString();
}

export function configureHref(settings: ReportSettings): string {
  return `/reports/${slugOf(settings.report)}?${settingsQuery(settings)}`;
}

export function previewHref(settings: ReportSettings): string {
  return `/reports/${slugOf(settings.report)}/preview?${settingsQuery(settings)}`;
}

export function previewBody(settings: ReportSettings) {
  return {
    report: settings.report,
    parameters: settings.parameters,
    ...(settings.columns ? { columns: settings.columns } : {}),
  };
}

export function exportBody(settings: ReportSettings, format: ReportFormat = settings.format): ExportRequest {
  return {
    ...previewBody(settings),
    format,
    ...(settings.includeTotals ? { includeTotals: true } : {}),
  };
}

/** A template keeps the report, filters, columns, format and totals; the period is chosen each time it is opened. */
export function templateBody(settings: ReportSettings, name: string, version?: number): TemplateRequest {
  const body = previewBody(settings);
  return {
    name: name.trim(),
    ...body,
    parameters: scheduleParameters(body.parameters),
    format: settings.format,
    includeTotals: settings.includeTotals,
    ...(version !== undefined ? { version } : {}),
  };
}

/** The period of an address (from, to, year), which a template's own settings do not carry. */
export function periodQuery(query: Query): Query {
  const period: Query = {};
  for (const name of ['from', 'to', 'year'] as const) {
    const value = query[name];
    if (typeof value === 'string') period[name] = value;
  }
  return period;
}

/** A template's settings, as the configure page opens them. */
export function settingsOfTemplate(template: {
  id: string;
  report: ReportKey;
  parameters: ReportParameters;
  columns?: string[];
  format?: ReportFormat;
  includeTotals: boolean;
}): Query {
  const query = new URLSearchParams(
    settingsQuery({
      report: template.report,
      parameters: template.parameters,
      ...(template.columns ? { columns: template.columns } : {}),
      format: template.format ?? 'XLSX',
      includeTotals: template.includeTotals,
      template: template.id,
    }),
  );
  return Object.fromEntries(query.entries());
}

/** A schedule's filters: each run sets the period itself. */
export function scheduleParameters(parameters: ReportParameters): ReportParameters {
  const rest = { ...parameters };
  delete rest.from;
  delete rest.to;
  delete rest.year;
  return rest;
}

/** The periods a schedule of the report may use, and whether it needs one. */
export function schedulePeriods(definition: Pick<ReportDefinition, 'parameters'>): {
  periods: SchedulePeriod[];
  required: boolean;
} {
  switch (periodKind(definition)) {
    case 'RANGE':
      return { periods: ['PREVIOUS_DAY', 'PREVIOUS_WEEK', 'PREVIOUS_MONTH'], required: true };
    case 'OPTIONAL_RANGE':
      return { periods: ['PREVIOUS_DAY', 'PREVIOUS_WEEK', 'PREVIOUS_MONTH'], required: false };
    case 'YEAR':
      return { periods: ['CURRENT_YEAR', 'PREVIOUS_YEAR'], required: true };
    default:
      return { periods: [], required: false };
  }
}

/** "2026-W48" → 48. */
export function weekNumber(week: string): number {
  return Number(/W(\d+)$/.exec(week)?.[1] ?? 0);
}

/** Runs of consecutive week numbers: [45, 46, 47, 49] → [[45, 47], [49, 49]]. */
export function weekRuns(weeks: readonly ApprovalWeek[]): [number, number][] {
  const runs: [number, number][] = [];
  for (const number of weeks.map((week) => weekNumber(week.week))) {
    const last = runs.at(-1);
    if (last && number === last[1] + 1) last[1] = number;
    else runs.push([number, number]);
  }
  return runs;
}

/**
 * What the approval notice says, from the backend's weeks: the approved weeks, and the weeks the chosen option
 * leaves out wholly or in part (still running or not approved yet).
 */
export function approvalNotice(weeks: ApprovalWeeks): {
  approved: ApprovalWeek[];
  missing: ApprovalWeek[];
  running: ApprovalWeek[];
} {
  return {
    approved: weeks.weeks.filter((week) => week.status === 'APPROVED'),
    missing: weeks.weeks.filter((week) => week.inclusion !== 'INCLUDED'),
    running: weeks.weeks.filter((week) => !week.ended),
  };
}

export type ActiveFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

/** The configure form: the settings as the page's controls hold them. */
export interface ConfigureValues {
  period: PeriodPreset;
  from?: string;
  to?: string;
  year: string;
  teamId?: string;
  employeeId?: string;
  projectId?: string;
  search: string;
  active: ActiveFilter;
  approval?: ReportApproval;
  leaveStatus?: string;
  leaveType?: string;
  /** Checked column keys, in catalog order. */
  columns: string[];
  format: ReportFormat;
  includeTotals: boolean;
}

export function valuesOf(
  settings: ReportSettings,
  definition: ReportDefinition,
  today: string,
): ConfigureValues {
  const p = settings.parameters;
  const kind = periodKind(definition);
  const chosen = settings.columns ? new Set(settings.columns) : undefined;
  return {
    period: kind === 'RANGE' || kind === 'OPTIONAL_RANGE' ? presetOf(p.from, p.to, today) : 'ANY',
    from: p.from,
    to: p.to,
    year: String(p.year ?? today.slice(0, 4)),
    teamId: p.teamId,
    employeeId: p.employeeId,
    projectId: p.projectId,
    search: p.search ?? '',
    active: p.active === true ? 'ACTIVE' : p.active === false ? 'INACTIVE' : 'ALL',
    approval: p.approval,
    leaveStatus: p.leaveStatus,
    leaveType: p.leaveType,
    columns: definition.columns.map((column) => column.key).filter((key) => !chosen || chosen.has(key)),
    format: settings.format,
    includeTotals: settings.includeTotals,
  };
}

/** The settings of the form, limited to the parameters the report accepts. */
export function settingsOf(
  values: ConfigureValues,
  definition: ReportDefinition,
  template?: string,
): ReportSettings {
  const parameters: ReportParameters = {};
  const kind = periodKind(definition);
  if (
    (kind === 'RANGE' || kind === 'OPTIONAL_RANGE') &&
    values.period !== 'ANY' &&
    values.from &&
    values.to
  ) {
    parameters.from = values.from;
    parameters.to = values.to;
  }
  if (kind === 'YEAR') parameters.year = Number(values.year);
  if (values.teamId && hasParameter(definition, 'teamId')) parameters.teamId = values.teamId;
  if (values.employeeId && hasParameter(definition, 'employeeId')) parameters.employeeId = values.employeeId;
  if (values.projectId && hasParameter(definition, 'projectId')) parameters.projectId = values.projectId;
  const search = values.search.trim();
  if (search && hasParameter(definition, 'search')) parameters.search = search;
  if (values.active !== 'ALL' && hasParameter(definition, 'active'))
    parameters.active = values.active === 'ACTIVE';
  if (values.approval && hasParameter(definition, 'approval')) parameters.approval = values.approval;
  if (values.leaveStatus && hasParameter(definition, 'leaveStatus')) {
    parameters.leaveStatus = values.leaveStatus as ReportParameters['leaveStatus'];
  }
  if (values.leaveType && hasParameter(definition, 'leaveType')) {
    parameters.leaveType = values.leaveType as ReportParameters['leaveType'];
  }
  const checked = new Set(values.columns);
  const columns = definition.columns.map((column) => column.key).filter((key) => checked.has(key));
  return {
    report: definition.key,
    parameters,
    ...(columns.length < definition.columns.length ? { columns } : {}),
    format: values.format,
    includeTotals: values.includeTotals,
    ...(template ? { template } : {}),
  };
}

/** Days from `from` to `to`, both included, for the "up to 92 days" check. */
export function periodDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}
