import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { actionTone, ENTITY_TYPES } from './auditView';

/*
 * Every action and record type the backend writes to the audit trail has a name in the audit log, so none shows as
 * a raw code. German and Albanian are held to the English keys by the translation file test.
 */

/** The backend's sources beside this app in the repository; absent when the dashboard is checked out alone. */
const BACKEND = join(__dirname, '..', '..', '..', '..', 'backend', 'src', 'main', 'java');

const audit = JSON.parse(
  readFileSync(join(__dirname, '..', '..', 'i18n', 'messages', 'en', 'audit.json'), 'utf8'),
) as {
  actions: Record<string, string>;
  entities: Record<string, string>;
};

function javaFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return javaFiles(path);
    return name.endsWith('.java') ? [path] : [];
  });
}

/**
 * Codes of the backend's `audit.record(action, entityType, …)` and `audit.recordAccess(…)` calls. An action may be
 * a choice of literals (`active ? "EMPLOYEE_ACTIVATED" : "EMPLOYEE_DEACTIVATED"`) or a prefix completed at run time
 * (`"LEAVE_REQUEST_" + outcome`); an action held in a variable is not seen.
 */
function backendAuditCodes() {
  const call = /\baudit\.record(?:Access)?\(\s*([^,]+?),\s*(?:"([A-Z][A-Z0-9_]*)")?/g;
  const actions = new Set<string>();
  const types = new Set<string>();
  for (const file of javaFiles(BACKEND)) {
    for (const [, action, type] of readFileSync(file, 'utf8').matchAll(call)) {
      for (const [, code] of action!.matchAll(/"([A-Z][A-Z0-9_]*)"/g)) actions.add(code!);
      if (type) types.add(type);
    }
  }
  return { actions: [...actions].sort(), types: [...types].sort() };
}

describe.skipIf(!existsSync(BACKEND))('audit log texts for what the backend records', () => {
  const { actions, types } = backendAuditCodes();

  it('finds the backend’s audit calls', () => {
    expect(actions.length).toBeGreaterThan(50);
    expect(actions).toEqual(expect.arrayContaining(['SITE_REPORT_REOPENED', 'BRIEFING_CONFIRMED']));
    expect(types).toEqual(expect.arrayContaining(['QUALIFICATION_TYPE', 'SITE_REPORT']));
  });

  it('names every action', () => {
    const named = Object.keys(audit.actions);
    const unnamed = actions.filter((code) =>
      code.endsWith('_') ? !named.some((key) => key.startsWith(code)) : !named.includes(code),
    );
    expect(unnamed).toEqual([]);
  });

  it('names every record type and offers it in the record type filter', () => {
    expect(types.filter((type) => !(type in audit.entities))).toEqual([]);
    expect(types.filter((type) => !(ENTITY_TYPES as readonly string[]).includes(type))).toEqual([]);
  });
});

describe('phase 4 action colours', () => {
  it('colours qualification, briefing and site report actions by kind of change', () => {
    expect(actionTone('QUALIFICATION_TYPE_DELETED')).toBe('danger');
    expect(actionTone('BRIEFING_CONFIRMED')).toBe('success');
    expect(actionTone('SITE_REPORT_REOPENED')).toBe('warning');
    expect(actionTone('SITE_REPORT_SUBMITTED')).toBe('info');
    expect(actionTone('BRIEFING_REMINDED')).toBe('info');
    expect(actionTone('BRIEFING_DUPLICATED')).toBe('info');
    expect(actionTone('BRIEFING_PROOF_EXPORTED')).toBe('neutral');
    expect(actionTone('SITE_REPORT_EXPORTED')).toBe('neutral');
  });
});
