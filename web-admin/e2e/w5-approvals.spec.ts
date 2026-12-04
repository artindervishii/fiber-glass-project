import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Page,
  request as apiRequest,
  test,
} from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import auth from '../src/i18n/messages/en/auth.json' with { type: 'json' };
import corrections from '../src/i18n/messages/en/corrections.json' with { type: 'json' };
import leave from '../src/i18n/messages/en/leave.json' with { type: 'json' };
import notifications from '../src/i18n/messages/en/notifications.json' with { type: 'json' };
import projects from '../src/i18n/messages/en/projects.json' with { type: 'json' };
import reports from '../src/i18n/messages/en/reports.json' with { type: 'json' };
import { currentStep, totp } from './totp';

/**
 * W5's approval, project, announcement and report flows, in the browser against the real backend (dev profile).
 * The dashboard account is FG-9005 (administrator, two-step sign-in with the secret kept in e2e/.auth, which is
 * gitignored). The requests it decides are sent first through the mobile API by seeded employees, on dates no
 * earlier run used, so every run has its own data. One sign-in serves the whole file: a two-step code works once.
 */

const BACKEND = process.env.BACKEND_URL ?? 'http://localhost:8080';
const PASSWORD = 'fiberglass-dev';
const ADMIN = 'FG-9005';
const STATE_FILE = join(dirname(fileURLToPath(import.meta.url)), '.auth', 'w5-fg-9005-totp.json');

/** Seeded employees that send the requests: one for corrections, one for leave and balances. */
const CORRECTION_EMPLOYEE = 'FG-2041';
const LEAVE_EMPLOYEE = 'FG-2042';

const RUN = Date.now();

// Serial: one sign-in for the file. Routes compile on first visit when the target is a dev server.
test.describe.configure({ mode: 'serial', timeout: 90_000 });

let context: BrowserContext;
let page: Page;
let backend: APIRequestContext;

interface TotpState {
  secret: string;
  lastStep: number;
  recoveryCodes?: string[];
}

function readState(): TotpState {
  if (!existsSync(STATE_FILE)) {
    throw new Error(`${STATE_FILE} is missing: FG-9005's two-step secret is needed to sign in.`);
  }
  return JSON.parse(readFileSync(STATE_FILE, 'utf8')) as TotpState;
}

/** A code the backend has not seen yet: each step works once, one step either side of now is accepted. */
async function freshCode(state: TotpState): Promise<{ code: string; step: number }> {
  let step = Math.max(currentStep(), state.lastStep + 1);
  while (step > currentStep() + 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    step = Math.max(currentStep(), state.lastStep + 1);
  }
  return { code: totp(state.secret, step), step };
}

async function signIn() {
  await page.goto('/sign-in');
  await page.getByLabel(auth.signIn.login).fill(ADMIN);
  await page.getByLabel(auth.signIn.password, { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: auth.signIn.submit, exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/two-step');
  const state = readState();
  const { code, step } = await freshCode(state);
  await page.getByLabel(auth.twoStep.codeLabel).fill(code);
  await page.getByRole('button', { name: auth.twoStep.submit }).click();
  writeFileSync(STATE_FILE, JSON.stringify({ ...state, lastStep: step }));
  await page.waitForURL((url) => url.pathname === '/');
}

/** A mobile session of a seeded employee, to send requests as the app does. */
async function employeeToken(login: string): Promise<string> {
  const response = await backend.post('/api/v1/auth/login', {
    data: { login, password: PASSWORD, deviceId: `w5-e2e-${login}`, deviceName: 'W5 e2e' },
  });
  expect(response.status(), `mobile sign-in of ${login}`).toBe(200);
  return ((await response.json()) as { accessToken: string }).accessToken;
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Weekdays from a start day, in an order that differs per run, so runs do not collide on the same day. */
function weekdays(from: string, count: number): string[] {
  const days: string[] = [];
  const start = new Date(`${from}T00:00:00Z`);
  for (let offset = 0; days.length < count; offset++) {
    const day = new Date(start.getTime() + offset * 86_400_000);
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) days.push(isoDay(day));
  }
  const shift = Math.floor(RUN / 1000) % days.length;
  return [...days.slice(shift), ...days.slice(0, shift)];
}

/** Posts the first body the backend accepts: a day already used by an earlier run is refused, the next is tried. */
async function firstAccepted(
  path: string,
  token: string,
  bodies: Record<string, unknown>[],
): Promise<{ id: string }> {
  const refusals: string[] = [];
  for (const body of bodies.slice(0, 12)) {
    const response = await backend.post(path, { headers: { Authorization: `Bearer ${token}` }, data: body });
    if (response.ok()) return (await response.json()) as { id: string };
    refusals.push(`${response.status()} ${((await response.json()) as { code?: string }).code ?? ''}`);
  }
  throw new Error(`No request was accepted at ${path}: ${refusals.join(', ')}`);
}

/** A forgotten clock-in for a past working day without a session. */
async function sendCorrection(note: string): Promise<string> {
  const token = await employeeToken(CORRECTION_EMPLOYEE);
  const bodies = weekdays('2026-06-01', 120).map((date) => ({
    type: 'MISSING_START',
    date,
    reasonCode: 'FORGOT_TO_START',
    note,
    requested: { startAt: `${date}T06:00:00Z`, endAt: `${date}T14:00:00Z`, breakMinutes: 30 },
  }));
  return (await firstAccepted('/api/v1/me/time-corrections', token, bodies)).id;
}

/**
 * One unpaid day off in the future (unpaid, so repeated runs never use up the annual balance). The backend takes
 * leave only up to the end of next year, so the days stay between March and December of next year.
 */
async function sendLeave(note: string): Promise<string> {
  const token = await employeeToken(LEAVE_EMPLOYEE);
  const bodies = weekdays(`${new Date().getUTCFullYear() + 1}-03-01`, 200).map((date) => ({
    type: 'UNPAID',
    startDate: date,
    endDate: date,
    note,
  }));
  return (await firstAccepted('/api/v1/me/leave-requests', token, bodies)).id;
}

function toast(text: string | RegExp) {
  return page.getByRole('status').filter({ hasText: text }).or(page.getByText(text));
}

test.beforeAll(async ({ browser }, testInfo) => {
  // A two-step code may have to wait for the next 30-second step.
  testInfo.setTimeout(120_000);
  const baseURL = testInfo.project.use.baseURL;
  if (!baseURL) throw new Error('The Playwright project has no baseURL.');
  context = await browser.newContext({ baseURL, locale: 'en-GB', viewport: { width: 1440, height: 900 } });
  // English texts, whatever language the account last chose; signing in sets the account's language again.
  const english = [{ name: 'fg_locale', value: 'en', url: baseURL }];
  await context.addCookies(english);
  page = await context.newPage();
  backend = await apiRequest.newContext({ baseURL: BACKEND });
  await signIn();
  await context.addCookies(english);
});

test.afterAll(async () => {
  await context?.close();
  await backend?.dispose();
});

test('approves a time correction and rejects another with a message', async () => {
  const approved = await sendCorrection(`W5 e2e ${RUN}: forgot to clock in`);
  await page.goto(`/time-corrections/${approved}`);
  await page.getByRole('button', { name: corrections.review.approve }).click();
  const approveDialog = page.getByRole('dialog', { name: corrections.approveDialog.title });
  await approveDialog.getByRole('button', { name: corrections.review.approve }).click();
  await expect(approveDialog).toBeHidden();
  await expect(page.getByText(corrections.outcome.APPROVEDBy.replace('{name}', '')).first()).toBeVisible();

  const rejected = await sendCorrection(`W5 e2e ${RUN}: second request`);
  await page.goto(`/time-corrections/${rejected}`);
  await page.getByRole('button', { name: corrections.review.reject, exact: true }).click();
  const rejectDialog = page.getByRole('dialog', { name: corrections.rejectDialog.title });
  // The message is required: the empty form says why.
  await rejectDialog.getByRole('button', { name: corrections.rejectDialog.confirm }).click();
  await expect(rejectDialog.getByText(corrections.rejectDialog.messageRequired)).toBeVisible();
  await rejectDialog
    .getByLabel(corrections.rejectDialog.message)
    .fill('Please send the times from your notebook.');
  await rejectDialog.getByRole('button', { name: corrections.rejectDialog.confirm }).click();
  await expect(rejectDialog).toBeHidden();
  await expect(page.getByText(corrections.outcome.REJECTEDBy.replace('{name}', '')).first()).toBeVisible();
  // The decision shows the message as sent, and the request history keeps it too.
  await expect(
    page.getByRole('definition').filter({ hasText: 'Please send the times from your notebook.' }),
  ).toBeVisible();
});

test('approves a leave request and rejects another with a message', async () => {
  const approved = await sendLeave(`W5 e2e ${RUN}: appointment`);
  await page.goto(`/leave/${approved}`);
  await page.getByRole('button', { name: leave.detail.approve }).click();
  const approveDialog = page.getByRole('dialog', { name: leave.approveDialog.title });
  await approveDialog.getByRole('button', { name: leave.detail.approve }).click();
  await expect(approveDialog).toBeHidden();
  await expect(page.getByText(leave.outcome.APPROVEDBy.replace('{name}', '')).first()).toBeVisible();

  const rejected = await sendLeave(`W5 e2e ${RUN}: second request`);
  await page.goto(`/leave/${rejected}`);
  await page.getByRole('button', { name: leave.detail.reject, exact: true }).click();
  const rejectDialog = page.getByRole('dialog', { name: leave.rejectDialog.title });
  await rejectDialog.getByLabel(leave.rejectDialog.message).fill('The crew is short that week.');
  await rejectDialog.getByRole('button', { name: leave.rejectDialog.confirm }).click();
  await expect(rejectDialog).toBeHidden();
  await expect(page.getByText(leave.outcome.REJECTEDBy.replace('{name}', '')).first()).toBeVisible();
});

test('adds a day to a leave balance and takes it back', async () => {
  await page.goto('/leave/balances');
  await page.getByRole('searchbox', { name: leave.balances.search }).fill(LEAVE_EMPLOYEE);
  const adjust = page.getByRole('button', { name: /^Adjust the balance of / });
  await expect(adjust).toHaveCount(1);
  const remainingBefore = await adjustBalance(adjust, leave.adjust.add, `W5 e2e ${RUN}: day in lieu`);
  const remainingAfter = await adjustBalance(
    adjust,
    leave.adjust.deduct,
    `W5 e2e ${RUN}: day in lieu undone`,
  );
  expect(remainingAfter).not.toBe(remainingBefore);
});

/** Opens the adjust dialog, saves one day in the given direction and returns the remaining balance it reports. */
async function adjustBalance(open: ReturnType<Page['getByRole']>, direction: string, reason: string) {
  await open.click();
  const dialog = page.getByRole('dialog', { name: leave.adjust.title });
  await dialog.getByRole('radio', { name: direction }).click();
  await dialog.getByLabel(leave.adjust.days).fill('1');
  await dialog.getByLabel(leave.adjust.reason).fill(reason);
  await dialog.getByRole('button', { name: leave.adjust.save }).click();
  await expect(dialog).toBeHidden();
  const saved = toast(/Balance adjusted · .* now has .* left/).first();
  await expect(saved).toBeVisible();
  return saved.innerText();
}

test('creates a project with a job site and a team, then archives it', async () => {
  const name = `W5 e2e ${RUN}`;
  await page.goto('/projects/new');
  await page.getByLabel(projects.form.name).fill(name);
  await page.getByLabel(projects.form.code).fill(`W5-E2E-${RUN}`);
  // The form starts with one job site.
  await page.getByLabel(projects.siteForm.name).fill('Cabinet 7');
  await page.getByLabel(projects.siteForm.city).fill('Leipzig');
  const team = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: projects.new.teamsTitle, exact: true }) })
    .getByRole('checkbox')
    .first();
  await team.check();
  await page.getByRole('button', { name: projects.new.create }).click();

  const created = toast(new RegExp(`${name} created · 1 job site · 1 team assigned`)).first();
  await expect(created).toBeVisible();
  await page.getByRole('button', { name: projects.toast.openProject }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(page.getByText('Cabinet 7').first()).toBeVisible();

  await page.getByRole('button', { name: projects.actions.more }).click();
  await page.getByRole('menuitem', { name: projects.actions.archive }).click();
  const archive = page.getByRole('dialog', { name: projects.archive.title.replace('{name}', name) });
  await archive.getByRole('button', { name: projects.archive.confirm }).click();
  await expect(toast(projects.toast.archived.replace('{name}', name)).first()).toBeVisible();
});

test('sends an announcement now and schedules another for tomorrow', async () => {
  await composeTo(LEAVE_EMPLOYEE, `W5 e2e ${RUN}: site briefing`);
  await page.getByRole('button', { name: /^Send to 1 employee$/ }).click();
  await page.waitForURL(/\/notifications\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1, name: `W5 e2e ${RUN}: site briefing` })).toBeVisible();

  await composeTo(LEAVE_EMPLOYEE, `W5 e2e ${RUN}: tomorrow's briefing`);
  await page.getByRole('radio', { name: notifications.form.later }).click();
  const day = page.getByRole('button', { name: notifications.form.date });
  await day.click();
  // The month grid opens on today: one day further is tomorrow.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: notifications.actions.schedule, exact: true }).click();
  await page.waitForURL(/\/notifications\/[0-9a-f-]{36}$/);
  await expect(toast(/Announcement scheduled for /).first()).toBeVisible();

  // Leave nothing queued for the employee: the scheduled one is deleted again.
  await page.getByRole('button', { name: notifications.actions.delete, exact: true }).click();
  const remove = page.getByRole('dialog', { name: notifications.delete.titleScheduled });
  await remove.getByRole('button', { name: notifications.delete.confirm }).click();
  await expect(toast(notifications.toast.deleted).first()).toBeVisible();
});

/** Opens a new announcement to one employee with a title and a message. */
async function composeTo(employee: string, title: string) {
  await page.goto('/notifications/new');
  await page.getByLabel(notifications.form.title, { exact: true }).fill(title);
  await page.getByLabel(notifications.form.body, { exact: true }).fill('Meet at the cabinet at 07:00.');
  await page.getByRole('radio', { name: notifications.compose.audience.EMPLOYEES }).click();
  await page.getByRole('button', { name: notifications.compose.addEmployee }).click();
  await page.getByRole('searchbox', { name: notifications.compose.searchEmployee }).fill(employee);
  await page.getByRole('button', { name: new RegExp(employee) }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByText(/1 employee · /)).toBeVisible();
}

test('exports a report and downloads it from the export history', async () => {
  await page.goto('/reports/attendance-sessions?from=2026-11-01&to=2026-11-30&format=CSV');
  await page.getByRole('button', { name: reports.configure.exportNow }).click();
  const ready = page.getByRole('dialog', { name: reports.exporting.readyTitle });
  await expect(ready).toBeVisible({ timeout: 30_000 });
  const fileName = (
    await ready
      .getByText(/\.csv$/)
      .first()
      .innerText()
  ).trim();
  await ready.getByRole('link', { name: reports.exporting.openHistory }).click();
  await page.waitForURL((url) => url.pathname === '/reports/exports');

  const row = page.getByRole('row', { name: new RegExp(fileName.replaceAll('.', '\\.')) }).first();
  await expect(row.getByText(reports.exportStatus.READY)).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    row.getByRole('button', { name: reports.exporting.download }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(fileName);
  const path = await download.path();
  // A semicolon-separated file with a byte-order mark, as the backend writes CSV.
  const content = readFileSync(path, 'utf8');
  expect(content.charCodeAt(0)).toBe(0xfeff);
  expect(content.split('\n')[0]).toContain(';');
});
