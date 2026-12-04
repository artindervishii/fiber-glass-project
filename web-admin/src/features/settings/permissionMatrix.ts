/*
 * The roles screen shows the backend's permission codes as a matrix of areas and actions. A scoped permission
 * (`leave.read.self|team|all`) is one cell whose value is the widest scope the role holds, as the backend
 * resolves it; an unscoped one (`teams.manage`) is a cell that is on or off. Codes the matrix doesn't place
 * are listed apart, so a permission the backend adds later can still be granted.
 */

export type Scope = 'SELF' | 'TEAM' | 'ALL';
export type CellValue = Scope | 'NONE';
export type MatrixAction = 'view' | 'create' | 'edit' | 'approve';

export const MATRIX_ACTIONS: readonly MatrixAction[] = ['view', 'create', 'edit', 'approve'];
const SCOPES: readonly Scope[] = ['SELF', 'TEAM', 'ALL'];
const SUFFIX: Record<Scope, string> = { SELF: 'self', TEAM: 'team', ALL: 'all' };
const WIDTH: Record<CellValue, number> = { NONE: 0, SELF: 1, TEAM: 2, ALL: 3 };

/** A scoped cell: `${base}.self|team|all`. An unscoped cell: one code, shown with the reach it has. */
export type CellDef = { base: string } | { code: string; reach: Scope };

export type AreaKey =
  | 'employees'
  | 'teams'
  | 'attendance'
  | 'timesheets'
  | 'corrections'
  | 'leave'
  | 'leaveBalances'
  | 'documents'
  | 'projects'
  | 'schedules'
  | 'announcements'
  | 'audit'
  | 'roles'
  | 'settings';

export interface AreaDef {
  key: AreaKey;
  /** Medical or other personal data that needs its own permission. */
  sensitive?: boolean;
  cells: Partial<Record<MatrixAction, CellDef>>;
}

export const AREAS: readonly AreaDef[] = [
  {
    key: 'employees',
    cells: { view: { base: 'employees.read' }, edit: { code: 'employees.manage', reach: 'ALL' } },
  },
  { key: 'teams', cells: { edit: { code: 'teams.manage', reach: 'ALL' } } },
  {
    key: 'attendance',
    cells: {
      view: { base: 'attendance.read' },
      create: { code: 'attendance.record', reach: 'SELF' },
      approve: { base: 'attendance.resolve' },
    },
  },
  {
    key: 'timesheets',
    cells: { view: { base: 'timesheets.read' }, approve: { base: 'timesheets.approve' } },
  },
  {
    key: 'corrections',
    cells: {
      view: { base: 'corrections.read' },
      create: { code: 'corrections.request', reach: 'SELF' },
      approve: { base: 'corrections.approve' },
    },
  },
  {
    key: 'leave',
    cells: {
      view: { base: 'leave.read' },
      create: { code: 'leave.request', reach: 'SELF' },
      approve: { base: 'leave.approve' },
    },
  },
  { key: 'leaveBalances', cells: { edit: { base: 'leave.balances.manage' } } },
  {
    key: 'documents',
    sensitive: true,
    cells: {
      view: { base: 'documents.medical.read' },
      create: { code: 'documents.upload', reach: 'SELF' },
    },
  },
  { key: 'projects', cells: { edit: { code: 'projects.manage', reach: 'ALL' } } },
  { key: 'schedules', cells: { edit: { code: 'schedules.manage', reach: 'ALL' } } },
  { key: 'announcements', cells: { create: { code: 'announcements.publish', reach: 'ALL' } } },
  { key: 'audit', sensitive: true, cells: { view: { code: 'audit.read', reach: 'ALL' } } },
  { key: 'roles', cells: { edit: { code: 'roles.manage', reach: 'ALL' } } },
  { key: 'settings', cells: { edit: { code: 'settings.manage', reach: 'ALL' } } },
];

export function isScoped(cell: CellDef): cell is { base: string } {
  return 'base' in cell;
}

export function scopedCode(base: string, scope: Scope): string {
  return `${base}.${SUFFIX[scope]}`;
}

/** The scopes the backend offers for a scoped permission (approvals have no "own", balances only "all"). */
export function scopesFor(base: string, available: ReadonlySet<string>): Scope[] {
  return SCOPES.filter((scope) => available.has(scopedCode(base, scope)));
}

/** What a cell shows for a set of granted codes. */
export function cellValue(cell: CellDef, granted: ReadonlySet<string>): CellValue {
  if (!isScoped(cell)) return granted.has(cell.code) ? cell.reach : 'NONE';
  let widest: CellValue = 'NONE';
  for (const scope of SCOPES) {
    if (granted.has(scopedCode(cell.base, scope)) && WIDTH[scope] > WIDTH[widest]) widest = scope;
  }
  return widest;
}

/** The granted codes after setting one cell; other cells keep exactly the codes they had. */
export function setCell(granted: ReadonlySet<string>, cell: CellDef, value: CellValue): Set<string> {
  const next = new Set(granted);
  if (!isScoped(cell)) {
    if (value === 'NONE') next.delete(cell.code);
    else next.add(cell.code);
    return next;
  }
  for (const scope of SCOPES) next.delete(scopedCode(cell.base, scope));
  if (value !== 'NONE') next.add(scopedCode(cell.base, value));
  return next;
}

/** Every code a cell of the matrix covers, for the backend's full list. */
export function matrixCodes(available: ReadonlySet<string>): Set<string> {
  const codes = new Set<string>();
  for (const area of AREAS) {
    for (const cell of Object.values(area.cells)) {
      if (isScoped(cell))
        for (const scope of scopesFor(cell.base, available)) codes.add(scopedCode(cell.base, scope));
      else codes.add(cell.code);
    }
  }
  return codes;
}

/** Areas with at least one cell the backend offers. */
export function visibleAreas(available: ReadonlySet<string>): AreaDef[] {
  return AREAS.filter((area) =>
    Object.values(area.cells).some((cell) =>
      isScoped(cell) ? scopesFor(cell.base, available).length > 0 : available.has(cell.code),
    ),
  );
}

/** How many cells (and listed codes) differ between two grants. */
export function changeCount(
  before: ReadonlySet<string>,
  after: ReadonlySet<string>,
  others: readonly string[],
): number {
  let count = 0;
  for (const area of AREAS) {
    for (const cell of Object.values(area.cells)) {
      if (cellValue(cell, before) !== cellValue(cell, after)) count += 1;
    }
  }
  for (const code of others) if (before.has(code) !== after.has(code)) count += 1;
  return count;
}
