import type { FieldError } from '@/api';
import type { Language } from '@/i18n';

import type {
  QuantityUnit,
  SiteReportQuantity,
  SiteReportResponse,
  SiteReportUpdateRequest,
  WeatherCondition,
} from './types';

/** Limits from the phase-4 contract (§ 3). */
export const LIMITS = {
  workPerformed: 4000,
  longText: 2000,
  activity: 120,
  quantities: 30,
  maxQuantity: 1_000_000,
  temperatureMin: -40,
  temperatureMax: 50,
  photos: 12,
  caption: 200,
} as const;

/** A quantity row as typed: the number stays text until it is sent. */
export interface QuantityDraft {
  /** Stable row identity for React keys and field errors. */
  key: string;
  activity: string;
  quantity: string;
  unit: QuantityUnit | null;
}

/** Everything the supervisor types; kept on the phone until the server has it. */
export interface SiteReportForm {
  condition: WeatherCondition | null;
  temperature: string;
  workPerformed: string;
  quantities: QuantityDraft[];
  obstructions: string;
  incidents: string;
  notes: string;
}

export type TextField = 'workPerformed' | 'obstructions' | 'incidents' | 'notes';

/** A field error code (`REQUIRED`, `INVALID`, `TOO_LONG`, …), shown through `fieldErrorMessage`. */
export type FormErrorCode = string;

/**
 * Errors by form field: `weather`, `temperature`, `workPerformed`, `obstructions`, `incidents`, `notes`,
 * `quantities` (the list), `photos`, and per row `quantity.<key>.activity|quantity|unit`.
 */
export type FormErrors = Readonly<Record<string, FormErrorCode>>;

export const rowField = (key: string, part: 'activity' | 'quantity' | 'unit') => `quantity.${key}.${part}`;

/** Name of a quantity row's place on the screen (see `firstMarkedField`). */
export const rowAnchor = (key: string) => `quantity.${key}`;
/** Name of a quantity row's Activity field (with the suggestions under it) on the screen. */
export const activityAnchor = (key: string) => `quantity.${key}.activity`;

const ROW_PARTS = ['activity', 'quantity', 'unit'] as const;
const FIELDS_BELOW_QUANTITIES = ['obstructions', 'incidents', 'notes', 'photos'] as const;

/**
 * The topmost marked field in screen order, as the name of its place on the screen: `weather` (with the
 * temperature), `workPerformed`, a quantity row (`rowAnchor`), `quantities`, `obstructions`, `incidents`,
 * `notes` or `photos`. Null without a marked field.
 */
export function firstMarkedField(errors: FormErrors, form: SiteReportForm): string | null {
  const marked = (field: string) => errors[field] !== undefined;
  if (marked('weather') || marked('temperature')) return 'weather';
  if (marked('workPerformed')) return 'workPerformed';
  const row = form.quantities.find((item) => ROW_PARTS.some((part) => marked(rowField(item.key, part))));
  if (row) return rowAnchor(row.key);
  if (marked('quantities')) return 'quantities';
  return FIELDS_BELOW_QUANTITIES.find(marked) ?? null;
}

let rowCounter = 0;
export function emptyQuantity(): QuantityDraft {
  rowCounter += 1;
  return { key: `q${Date.now().toString(36)}${rowCounter}`, activity: '', quantity: '', unit: null };
}

const DECIMAL = /^\d+(?:[.,]\d+)?$/;

/**
 * A quantity as typed with either separator ("12,5", "12.5", "1 250" is refused: no grouping). Null when it
 * is not a plain decimal number.
 */
export function parseDecimal(text: string): number | null {
  const trimmed = text.trim();
  if (!DECIMAL.test(trimmed)) return null;
  const value = Number(trimmed.replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

/** Decimals after the separator ("12,50" → 2). */
function decimalPlaces(text: string): number {
  const separator = text.trim().search(/[.,]/);
  return separator < 0 ? 0 : text.trim().length - separator - 1;
}

/** The language's decimal separator: a comma in German and Albanian, a point in English. */
export function decimalSeparator(language: Language | undefined): ',' | '.' {
  return language === 'de' || language === 'sq' ? ',' : '.';
}

/** A number from the server as the field shows it ("12.5" → "12,5" in German). */
export function formatDecimal(value: number, language: Language | undefined): string {
  const text = String(Math.round(value * 100) / 100);
  return decimalSeparator(language) === ',' ? text.replace('.', ',') : text;
}

/** Whole degrees Celsius; the minus may be typed as "-" or "−". Null for anything else. */
export function parseTemperature(text: string): number | null {
  const trimmed = text.trim().replace('−', '-');
  if (!/^-?\d{1,2}$/.test(trimmed)) return null;
  return Number(trimmed);
}

export function formFromReport(report: SiteReportResponse, language: Language | undefined): SiteReportForm {
  return {
    condition: report.weather?.condition ?? null,
    temperature:
      report.weather?.temperatureC !== undefined ? String(Math.round(report.weather.temperatureC)) : '',
    workPerformed: report.workPerformed ?? '',
    quantities: report.quantities.map((quantity) => ({
      ...emptyQuantity(),
      activity: quantity.activity,
      quantity: formatDecimal(quantity.quantity, language),
      unit: quantity.unit,
    })),
    obstructions: report.obstructions ?? '',
    incidents: report.incidents ?? '',
    notes: report.notes ?? '',
  };
}

function isBlankRow(row: QuantityDraft): boolean {
  return row.activity.trim() === '' && row.quantity.trim() === '' && row.unit === null;
}

/** Problems with one quantity row; an untouched row has none. */
function rowErrors(row: QuantityDraft): Record<string, FormErrorCode> {
  if (isBlankRow(row)) return {};
  const errors: Record<string, FormErrorCode> = {};
  const activity = row.activity.trim();
  if (!activity) errors[rowField(row.key, 'activity')] = 'REQUIRED';
  else if (activity.length > LIMITS.activity) errors[rowField(row.key, 'activity')] = 'TOO_LONG';
  if (!row.quantity.trim()) errors[rowField(row.key, 'quantity')] = 'REQUIRED';
  else {
    const value = parseDecimal(row.quantity);
    if (value === null || decimalPlaces(row.quantity) > 2) errors[rowField(row.key, 'quantity')] = 'INVALID';
    else if (value <= 0) errors[rowField(row.key, 'quantity')] = 'TOO_SMALL';
    else if (value > LIMITS.maxQuantity) errors[rowField(row.key, 'quantity')] = 'TOO_LARGE';
  }
  if (!row.unit) errors[rowField(row.key, 'unit')] = 'REQUIRED';
  return errors;
}

function temperatureError(form: SiteReportForm): FormErrorCode | null {
  if (!form.temperature.trim()) return null;
  const value = parseTemperature(form.temperature);
  if (value === null) return 'INVALID';
  if (value < LIMITS.temperatureMin) return 'TOO_SMALL';
  if (value > LIMITS.temperatureMax) return 'TOO_LARGE';
  return null;
}

/** What a draft save would hold back: rows or a temperature that are not valid yet. Shown on the fields. */
export function draftErrors(form: SiteReportForm): FormErrors {
  const errors: Record<string, FormErrorCode> = {};
  for (const row of form.quantities) Object.assign(errors, rowErrors(row));
  const temperature = temperatureError(form);
  if (temperature) errors.temperature = temperature;
  return errors;
}

/** Everything the server checks on submit, so the supervisor sees it on the fields before sending. */
export function submitErrors(form: SiteReportForm): FormErrors {
  const errors: Record<string, FormErrorCode> = { ...draftErrors(form) };
  if (!form.condition) errors.weather = 'REQUIRED';
  if (!form.workPerformed.trim()) errors.workPerformed = 'REQUIRED';
  return errors;
}

export interface BuiltRequest {
  request: SiteReportUpdateRequest;
  /** Form row index of each sent quantity, to put the server's `quantities[i]` errors on the right row. */
  sentRows: number[];
  /** Something typed could not be sent yet (an incomplete row, a temperature without weather). */
  held: boolean;
}

function optionalText(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

/** The `PUT` body: complete, valid rows only; empty texts left out (absent, not null). */
export function toUpdateRequest(form: SiteReportForm, version: number): BuiltRequest {
  const quantities: SiteReportQuantity[] = [];
  const sentRows: number[] = [];
  let held = false;
  form.quantities.forEach((row, index) => {
    if (isBlankRow(row)) return;
    const value = parseDecimal(row.quantity);
    if (Object.keys(rowErrors(row)).length > 0 || value === null || !row.unit) {
      held = true;
      return;
    }
    quantities.push({ activity: row.activity.trim(), quantity: value, unit: row.unit });
    sentRows.push(index);
  });

  const temperature = parseTemperature(form.temperature);
  const temperatureValid = temperature !== null && temperatureError(form) === null;
  if (form.temperature.trim() && (!temperatureValid || !form.condition)) held = true;

  const request: SiteReportUpdateRequest = {
    quantities,
    version,
    ...(form.condition
      ? { weather: { condition: form.condition, ...(temperatureValid ? { temperatureC: temperature } : {}) } }
      : {}),
  };
  const workPerformed = optionalText(form.workPerformed);
  const obstructions = optionalText(form.obstructions);
  const incidents = optionalText(form.incidents);
  const notes = optionalText(form.notes);
  if (workPerformed) request.workPerformed = workPerformed;
  if (obstructions) request.obstructions = obstructions;
  if (incidents) request.incidents = incidents;
  if (notes) request.notes = notes;
  return { request, sentRows, held };
}

/** The content of a report or request without its version, for "is there anything new to save?". */
export function contentKey(
  value: Pick<
    SiteReportUpdateRequest,
    'weather' | 'workPerformed' | 'quantities' | 'obstructions' | 'incidents' | 'notes'
  >,
): string {
  return JSON.stringify([
    value.weather?.condition ?? null,
    value.weather?.temperatureC ?? null,
    value.workPerformed ?? '',
    value.quantities.map((q) => [q.activity, q.quantity, q.unit]),
    value.obstructions ?? '',
    value.incidents ?? '',
    value.notes ?? '',
  ]);
}

const QUANTITY_FIELD = /^quantities(?:\[(\d+)\]|\.(\d+))\.(activity|quantity|unit)$/;

/** The server's field errors on the form's fields; `sentRows` maps `quantities[i]` back to the typed row. */
export function serverFieldErrors(
  fieldErrors: readonly FieldError[],
  form: SiteReportForm,
  sentRows: readonly number[],
): { errors: FormErrors; unmatched: FieldError[] } {
  const errors: Record<string, FormErrorCode> = {};
  const unmatched: FieldError[] = [];
  for (const fieldError of fieldErrors) {
    const { field, code } = fieldError;
    const quantity = QUANTITY_FIELD.exec(field);
    if (quantity) {
      const sentIndex = Number(quantity[1] ?? quantity[2]);
      const row = form.quantities[sentRows[sentIndex] ?? -1];
      if (row) errors[rowField(row.key, quantity[3] as 'activity' | 'quantity' | 'unit')] = code;
      else unmatched.push(fieldError);
    } else if (field === 'weather' || field === 'weather.condition') errors.weather = code;
    else if (field === 'weather.temperatureC') errors.temperature = code;
    else if (
      ['workPerformed', 'obstructions', 'incidents', 'notes', 'quantities', 'photos'].includes(field)
    ) {
      errors[field] = code;
    } else unmatched.push(fieldError);
  }
  return { errors, unmatched };
}

/** Field errors that a change to `field` makes obsolete (the row's own error goes when the row changes). */
export function withoutError(errors: FormErrors, field: string): FormErrors {
  if (!(field in errors)) return errors;
  const { [field]: _removed, ...rest } = errors;
  return rest;
}
