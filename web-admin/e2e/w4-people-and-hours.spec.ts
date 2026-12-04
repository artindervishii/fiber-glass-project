import { type Browser, expect, type Page, test as base } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import attendance from '../src/i18n/messages/en/attendance.json' with { type: 'json' };
import auth from '../src/i18n/messages/en/auth.json' with { type: 'json' };
import common from '../src/i18n/messages/en/common.json' with { type: 'json' };
import employees from '../src/i18n/messages/en/employees.json' with { type: 'json' };
import hours from '../src/i18n/messages/en/hours.json' with { type: 'json' };
import { currentStep, totp } from './totp';

/**
 * Employees, attendance and working hours against the real backend (dev profile seed), signed in as FG-9004
 * (admin). The account requires two-step sign-in: the first run sets it up and keeps the secret in e2e/.auth
 * (gitignored). Only records this file creates are changed, plus the review of one past week of Lena Schulz
 * (FG-2043), which every run asks about and approves again.
 */

const LOGIN = 'FG-9004';
const PASSWORD = 'fiberglass-dev';
const HERE = dirname(fileURLToPath(import.meta.url));
const TOTP_FILE = join(HERE, '.auth', 'fg-9004-totp.json');
const SESSION_FILE = join(HERE, '.auth', 'fg-9004-session.json');
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const LENA = '0193a0de-0000-7000-8000-000000000207';
const ARBEN = 'Arben Krasniqi';
/** A finished week; clarification works in any review status, so asking first makes approving repeatable. */
const LENA_WEEK = '2026-10-05';

interface TotpState {
  secret: string;
  lastStep: number;
}

function readTotp(): TotpState | undefined {
  return existsSync(TOTP_FILE) ? (JSON.parse(readFileSync(TOTP_FILE, 'utf8')) as TotpState) : undefined;
}

function writeTotp(state: TotpState) {
  mkdirSync(dirname(TOTP_FILE), { recursive: true });
  writeFileSync(TOTP_FILE, JSON.stringify(state));
}

/** A code the backend has not seen yet: each step works once, one step either side of now is accepted. */
async function freshCode(page: Page, state: TotpState) {
  let step = Math.max(currentStep(), state.lastStep + 1);
  while (step > currentStep() + 1) {
    await page.waitForTimeout(1000);
    step = Math.max(currentStep(), state.lastStep + 1);
  }
  return { code: totp(state.secret, step), step };
}

async function signIn(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ baseURL, locale: 'en-GB' });
  await context.addCookies([{ name: 'fg_locale', value: 'en', url: baseURL }]);
  const page = await context.newPage();
  await page.goto('/sign-in');
  await page.getByLabel(auth.signIn.login).fill(LOGIN);
  await page.getByLabel(auth.signIn.password, { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: auth.signIn.submit, exact: true }).click();
  await page.waitForURL((url) => url.pathname !== '/sign-in');

  if (new URL(page.url()).pathname === '/two-step-setup') {
    const secretText = page.getByText(/^([A-Z2-7]{4} ?)+[A-Z2-7]{0,4}$/);
    await expect(secretText).toBeVisible();
    const state = { secret: (await secretText.innerText()).replace(/\s/g, ''), lastStep: 0 };
    const { code, step } = await freshCode(page, state);
    await page.getByLabel(auth.twoStepSetup.step2).fill(code);
    await page.getByRole('button', { name: auth.twoStepSetup.confirm }).click();
    await expect(page.getByRole('list', { name: auth.twoStepSetup.recoveryListLabel })).toBeVisible();
    writeTotp({ ...state, lastStep: step });
    await page.getByRole('checkbox', { name: auth.twoStepSetup.savedConfirm }).click();
    await page.getByRole('button', { name: auth.twoStepSetup.continue, exact: true }).click();
  } else if (new URL(page.url()).pathname === '/two-step') {
    const state = readTotp();
    if (!state) throw new Error(`${LOGIN} uses two-step sign-in but ${TOTP_FILE} is missing.`);
    const { code, step } = await freshCode(page, state);
    await page.getByLabel(auth.twoStep.codeLabel).fill(code);
    await page.getByRole('button', { name: auth.twoStep.submit }).click();
    writeTotp({ ...state, lastStep: step });
  }
  await page.waitForURL((url) => url.pathname === '/');
  await context.storageState({ path: SESSION_FILE });
  await context.close();
}

/** Signs in once for the whole file (a code can't be used twice) and starts every test with that session. */
const test = base.extend<object, { session: string }>({
  session: [
    async ({ browser }, provide, workerInfo) => {
      const baseURL = String(workerInfo.project.use.baseURL);
      await signIn(browser, baseURL);
      await provide(SESSION_FILE);
    },
    // A dev server compiles each page on first visit; signing in can take a while there.
    { scope: 'worker', timeout: 120_000 },
  ],
  storageState: async ({ session }, provide) => provide(session),
  // The account's own language would win after sign-in; the texts below are the English ones.
  page: async ({ page, context, baseURL }, provide) => {
    await context.addCookies([{ name: 'fg_locale', value: 'en', url: String(baseURL) }]);
    await provide(page);
  },
});

test.describe.configure({ mode: 'serial', timeout: 90_000 });

/** Waits for the invitation mail to the address in the local Mailpit inbox and returns its text. */
async function invitationMail(page: Page, to: string): Promise<{ subject: string; text: string }> {
  let id: string | undefined;
  await expect
    .poll(
      async () => {
        const response = await page.request.get(`${MAILPIT}/api/v1/search`, {
          params: { query: `to:"${to}"` },
        });
        const body = (await response.json()) as { messages: { ID: string }[] };
        id = body.messages[0]?.ID;
        return id;
      },
      { timeout: 20_000, message: `no mail to ${to} in Mailpit` },
    )
    .toBeTruthy();
  const message = await page.request.get(`${MAILPIT}/api/v1/message/${id}`);
  const body = (await message.json()) as { Subject: string; Text: string };
  return { subject: body.Subject, text: body.Text };
}

const stamp = Date.now().toString(36);
const newEmployee = {
  firstName: 'Testa',
  lastName: `Eweivier ${stamp}`,
  number: `W4-${stamp}`.toUpperCase(),
  email: `w4.e2e.${stamp}@example.com`,
};

test('adds an employee with an emailed invitation that arrives in the inbox', async ({ page }) => {
  const t = employees.new;
  await page.goto('/employees/new');
  await page.getByLabel(t.firstName).fill(newEmployee.firstName);
  await page.getByLabel(t.lastName).fill(newEmployee.lastName);
  // Optional fields carry "(optional)" in their name.
  await page.getByRole('textbox', { name: new RegExp(`^${t.email}\\b`) }).fill(newEmployee.email);
  await page.getByLabel(t.employeeNumber).fill(newEmployee.number);
  await page.getByRole('radio', { name: t.onboardingInvite }).check();
  await page.getByRole('button', { name: t.submitInvite }).click();

  const name = `${newEmployee.firstName} ${newEmployee.lastName}`;
  await expect(
    page.getByRole('heading', { name: employees.created.title.replace('{name}', name) }),
  ).toBeVisible();
  // The page follows the invitation until the mail server has accepted it.
  await expect(page.getByText(employees.created.invitationSent)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(employees.created.passwordTitle)).toHaveCount(0);

  const mail = await invitationMail(page, newEmployee.email);
  expect(mail.subject.length).toBeGreaterThan(0);
  expect(mail.text).toMatch(/https?:\/\/\S+/);
});

test('deactivates that employee from the profile', async ({ page }) => {
  const name = `${newEmployee.firstName} ${newEmployee.lastName}`;
  await page.goto(`/employees?q=${encodeURIComponent(newEmployee.number)}`);
  await page.getByRole('link', { name }).first().click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(page.getByText(common.status.INVITED, { exact: true })).toBeVisible();

  await page.getByRole('button', { name: employees.profile.deactivate }).click();
  const dialog = page.getByRole('dialog', { name: employees.deactivate.title.replace('{name}', name) });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: employees.deactivate.confirm, exact: true }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText(common.status.INACTIVE, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: employees.profile.activate })).toBeVisible();
});

test('opens today’s session drawer from the attendance list and closes it again', async ({ page }) => {
  await page.goto('/attendance');
  await expect(page.getByRole('heading', { level: 1, name: attendance.title })).toBeVisible();
  await page.getByRole('row', { name: new RegExp(ARBEN) }).click();

  const drawer = page.getByRole('dialog', { name: attendance.drawer.title });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText(ARBEN)).toBeVisible();
  await expect(page).toHaveURL(/employee=.*&day=\d{4}-\d{2}-\d{2}/);

  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(page).not.toHaveURL(/employee=/);
});

test('opens the drawer on the day of an event to review from its link', async ({ page }) => {
  // Ask the backend through the dashboard's own proxy, with this session, for one event waiting for review.
  await page.goto('/attendance');
  const event = await page.evaluate(async () => {
    const response = await fetch('/api/backend/api/v1/attendance/events?status=NEEDS_REVIEW&page=0&size=1');
    if (!response.ok) throw new Error(`Events request failed with ${response.status}`);
    const body = (await response.json()) as { items: { id: string; employee: { displayName: string } }[] };
    return body.items[0];
  });
  test.skip(!event, 'The dev data has no attendance event waiting for review.');

  await page.goto(`/attendance?event=${event!.id}`);
  const drawer = page.getByRole('dialog', { name: attendance.drawer.title });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText(event!.employee.displayName).first()).toBeVisible();
});

test('asks about a finished week, then approves it', async ({ page }) => {
  await page.goto(`/working-hours/${LENA}?date=${LENA_WEEK}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Lena Schulz' })).toBeVisible();

  await page.getByRole('button', { name: hours.actions.clarify }).click();
  const clarify = page.getByRole('dialog', { name: hours.clarify.title });
  await clarify.getByRole('button', { name: hours.clarify.topic.missingEntry }).click();
  await expect(clarify.getByLabel(hours.clarify.message)).toHaveValue(hours.clarify.template.missingEntry);
  await clarify.getByRole('button', { name: hours.clarify.send }).click();
  await expect(clarify).toBeHidden();
  await expect(page.getByText(hours.clarify.sent.replace('{name}', 'Lena Schulz'))).toBeVisible();
  await expect(page.getByText(hours.reviewStatus.CLARIFICATION_REQUESTED).first()).toBeVisible();

  await page.getByRole('button', { name: hours.actions.approve }).click();
  const approve = page.getByRole('dialog', { name: 'Approve this week?' });
  await approve.getByRole('button', { name: 'Approve week' }).click();
  await expect(approve).toBeHidden();
  await expect(page.getByText('Week approved for Lena Schulz')).toBeVisible();
  await expect(page.getByText(hours.reviewStatus.APPROVED).first()).toBeVisible();
  await expect(page.getByRole('button', { name: hours.actions.approve })).toHaveCount(0);
});
