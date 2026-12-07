import { type APIRequestContext, type Browser, expect, type Page, test as base } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import auth from '../src/i18n/messages/en/auth.json' with { type: 'json' };
import employees from '../src/i18n/messages/en/employees.json' with { type: 'json' };
import shell from '../src/i18n/messages/en/shell.json' with { type: 'json' };
import { currentStep, totp } from './totp';

/**
 * Onboarding and passwords against the real backend and the local Mailpit inbox: an emailed activation link, a
 * temporary password with the forced change, a reset through "Forgot password" and a copied activation link.
 *
 * The administrator is FG-9004 (dev seed) with its two-step secret in e2e/.auth, as in the other specs, unless
 * E2E_ADMIN_LOGIN, E2E_ADMIN_PASSWORD and E2E_ADMIN_TOTP_FILE name another administrator. Every employee this file
 * adds has a `Y2-` number and a `@y2-check.test` address and is deactivated at the end. A failed welcome email
 * can't be caused against a working Mailpit, so resending after a failure is left to the unit tests.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const ADMIN_LOGIN = process.env.E2E_ADMIN_LOGIN ?? 'FG-9004';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'fiberglass-dev';
const TOTP_FILE =
  process.env.E2E_ADMIN_TOTP_FILE ?? join(HERE, '.auth', `${ADMIN_LOGIN.toLowerCase()}-totp.json`);
const SESSION_FILE = join(HERE, '.auth', 'y2-admin-session.json');
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';

/** Subjects of the backend's emails in every language an employee may have. */
const SUBJECTS = {
  invitation: /Set up your|Dein Konto bei|Konfiguro llogarinë/,
  reset: /Reset your password|Passwort zurücksetzen|Rivendos fjalëkalimin/,
  changed: /Your password was changed|Dein Passwort wurde geändert|Fjalëkalimi yt u ndryshua/,
};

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

/** A page in a new browser context without a session, in English. */
async function signedOutPage(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ baseURL, locale: 'en-GB' });
  await context.addCookies([{ name: 'fg_locale', value: 'en', url: baseURL }]);
  return context.newPage();
}

async function submitSignIn(page: Page, login: string, password: string) {
  await page.goto('/sign-in');
  await page.getByLabel(auth.signIn.login).fill(login);
  await page.getByLabel(auth.signIn.password, { exact: true }).fill(password);
  await page.getByRole('button', { name: auth.signIn.submit, exact: true }).click();
  await page.waitForURL((url) => url.pathname !== '/sign-in');
}

async function signInAdmin(browser: Browser, baseURL: string) {
  const page = await signedOutPage(browser, baseURL);
  await submitSignIn(page, ADMIN_LOGIN, ADMIN_PASSWORD);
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
    if (!state) throw new Error(`${ADMIN_LOGIN} uses two-step sign-in but ${TOTP_FILE} is missing.`);
    const { code, step } = await freshCode(page, state);
    await page.getByLabel(auth.twoStep.codeLabel).fill(code);
    await page.getByRole('button', { name: auth.twoStep.submit }).click();
    writeTotp({ ...state, lastStep: step });
  }
  await page.waitForURL((url) => url.pathname === '/');
  await page.context().storageState({ path: SESSION_FILE });
  await page.context().close();
}

/** Signs the administrator in once for the whole file (a code can't be used twice). */
const test = base.extend<object, { session: string }>({
  session: [
    async ({ browser }, provide, workerInfo) => {
      await signInAdmin(browser, String(workerInfo.project.use.baseURL));
      await provide(SESSION_FILE);
    },
    { scope: 'worker', timeout: 120_000 },
  ],
  storageState: async ({ session }, provide) => provide(session),
  page: async ({ page, context, baseURL }, provide) => {
    await context.addCookies([{ name: 'fg_locale', value: 'en', url: String(baseURL) }]);
    await provide(page);
  },
});

test.describe.configure({ mode: 'serial', timeout: 120_000 });

/** Mail IDs already read, so each wait returns the next email to that address. */
const seenMail = new Set<string>();

/** Waits for the next email to the address (newest first in Mailpit) and returns its subject and text. */
async function nextMail(request: APIRequestContext, to: string, subject: RegExp) {
  let id: string | undefined;
  await expect
    .poll(
      async () => {
        const response = await request.get(`${MAILPIT}/api/v1/search`, { params: { query: `to:"${to}"` } });
        const body = (await response.json()) as { messages: { ID: string; Subject: string }[] };
        id = body.messages.find((m) => !seenMail.has(m.ID) && subject.test(m.Subject))?.ID;
        return id;
      },
      { timeout: 30_000, message: `no new mail to ${to} matching ${subject}` },
    )
    .toBeTruthy();
  seenMail.add(id!);
  const message = await request.get(`${MAILPIT}/api/v1/message/${id}`);
  const body = (await message.json()) as { Subject: string; Text: string };
  return { subject: body.Subject, text: body.Text };
}

/** The link in an email, on this test's dashboard (the backend's links name the configured dashboard address). */
function linkIn(text: string, path: '/accept-invitation' | '/reset-password'): string {
  const match = text.match(new RegExp(`https?://[^\\s<>"]+${path}#token=[A-Za-z0-9_-]+`));
  if (!match) throw new Error(`no ${path} link in the email`);
  const url = new URL(match[0]);
  return `${url.pathname}${url.hash}`;
}

/** A password the backend accepts: long, random, and not the person's name or number. */
const newPassword = () => `harbour-${randomBytes(6).toString('base64url')}-lantern`;

const stamp = Date.now().toString(36).toUpperCase();
const people = {
  invited: {
    firstName: 'Yara',
    lastName: `Invite ${stamp}`,
    number: `Y2-${stamp}-I`,
    email: `y2.invite.${stamp.toLowerCase()}@y2-check.test`,
    role: 'SUPERVISOR' as const,
  },
  temporary: {
    firstName: 'Yll',
    lastName: `Temporary ${stamp}`,
    number: `Y2-${stamp}-T`,
    email: undefined,
    role: 'SUPERVISOR' as const,
  },
  linked: {
    firstName: 'Ylli',
    lastName: `Link ${stamp}`,
    number: `Y2-${stamp}-L`,
    email: `y2.link.${stamp.toLowerCase()}@y2-check.test`,
    role: 'EMPLOYEE' as const,
  },
};
type Person = (typeof people)[keyof typeof people];
const nameOf = (person: Person) => `${person.firstName} ${person.lastName}`;

/** Employees this file added, deactivated at the end. */
const added: string[] = [];
let invitedPassword = '';

const t = employees.new;

/** Adds the person through Employees › New and returns their ID; the page then shows what happened. */
async function addEmployee(page: Page, person: Person, temporary?: 'GENERATE' | 'MANUAL', chosen?: string) {
  await page.goto('/employees/new');
  await page.getByLabel(t.firstName).fill(person.firstName);
  await page.getByLabel(t.lastName).fill(person.lastName);
  if (person.email) {
    await page.getByRole('textbox', { name: new RegExp(`^${t.email}\\b`) }).fill(person.email);
  }
  await page.getByLabel(t.employeeNumber).fill(person.number);
  if (person.role !== 'EMPLOYEE') {
    await page.getByRole('checkbox', { name: new RegExp(`^${shell.roles[person.role]}`) }).check();
  }
  if (temporary) {
    await page.getByRole('radio', { name: new RegExp(`^${t.onboardingPassword}`) }).check();
    if (temporary === 'MANUAL') {
      await page.getByRole('radio', { name: new RegExp(`^${employees.temporaryPassword.manual}`) }).check();
      await page.getByLabel(employees.temporaryPassword.label, { exact: true }).fill(chosen ?? '');
    }
    await page.getByRole('button', { name: t.submitPassword }).click();
  } else {
    await expect(page.getByRole('radio', { name: new RegExp(`^${t.onboardingInvite}`) })).toBeChecked();
    await page.getByRole('button', { name: t.submitInvite }).click();
  }
  await expect(
    page.getByRole('heading', { name: employees.created.title.replace('{name}', nameOf(person)) }),
  ).toBeVisible({ timeout: 20_000 });
  const href = await page.getByRole('link', { name: employees.created.openProfile }).getAttribute('href');
  const id = href?.split('/').pop();
  if (!id) throw new Error('no profile link after adding');
  added.push(id);
  return id;
}

/** Chooses a password on an activation or reset page and saves it. */
async function choosePassword(page: Page, password: string, submit: string) {
  await page.getByLabel(auth.setPassword.new, { exact: true }).fill(password);
  await page.getByLabel(auth.setPassword.repeat, { exact: true }).fill(password);
  await page.getByRole('button', { name: submit }).click();
}

test.afterAll(async ({ browser, baseURL }) => {
  if (added.length === 0) return;
  const context = await browser.newContext({ baseURL, storageState: SESSION_FILE });
  for (const id of added) {
    const response = await context.request.post(`/api/backend/api/v1/employees/${id}/deactivate`, {
      headers: { origin: String(baseURL) },
    });
    expect(response.status(), `deactivating ${id}`).toBeLessThan(300);
  }
  await context.close();
});

test('emails an activation link; the employee activates the account and signs in', async ({
  page,
  browser,
  baseURL,
}) => {
  const person = people.invited;
  await addEmployee(page, person);
  // The page follows the welcome email until the mail server has it.
  await expect(page.getByText(employees.created.delivery.SENT)).toBeVisible({ timeout: 30_000 });

  const mail = await nextMail(page.request, person.email, SUBJECTS.invitation);
  const visitor = await signedOutPage(browser, String(baseURL));
  await visitor.goto(linkIn(mail.text, '/accept-invitation'));
  await expect(
    visitor.getByRole('heading', {
      name: auth.setPassword.invitationTitle.replace('{name}', nameOf(person)),
    }),
  ).toBeVisible();
  // The token leaves the address bar as soon as the page has read it.
  await expect.poll(() => new URL(visitor.url()).hash).toBe('');

  invitedPassword = newPassword();
  await choosePassword(visitor, invitedPassword, auth.setPassword.invitationSubmit);
  await expect(visitor.getByRole('heading', { name: auth.setPassword.invitationDoneTitle })).toBeVisible();
  await visitor.getByRole('link', { name: auth.setPassword.goToSignIn }).click();

  await submitSignIn(visitor, person.number, invitedPassword);
  await visitor.waitForURL((url) => url.pathname === '/');
  await visitor.context().close();

  await page.goto(`/employees/${added.at(-1)}`);
  await expect(page.getByText(employees.setupState.ACTIVE, { exact: true })).toBeVisible();
});

test('hands over a generated temporary password; the employee must change it at sign-in', async ({
  page,
  browser,
  baseURL,
}) => {
  const person = people.temporary;
  await addEmployee(page, person, 'GENERATE');
  const shown = page.getByLabel(employees.oneTimePassword.label, { exact: true });
  const temporary = (await shown.innerText()).trim();
  expect(temporary.length).toBeGreaterThan(7);
  await expect(page.getByText(employees.setupState.TEMPORARY_PASSWORD, { exact: true })).toBeVisible();

  const visitor = await signedOutPage(browser, String(baseURL));
  await submitSignIn(visitor, person.number, temporary);
  await visitor.waitForURL((url) => url.pathname === '/change-password');
  const chosen = newPassword();
  await visitor.getByLabel(auth.changePassword.current, { exact: true }).fill(temporary);
  await visitor.getByLabel(auth.changePassword.new, { exact: true }).fill(chosen);
  await visitor.getByLabel(auth.changePassword.repeat, { exact: true }).fill(chosen);
  await visitor.getByRole('button', { name: auth.changePassword.submit }).click();
  await visitor.waitForURL((url) => url.pathname === '/');
  await visitor.context().close();

  // The new password signs in on its own, without another forced change.
  const again = await signedOutPage(browser, String(baseURL));
  await submitSignIn(again, person.number, chosen);
  await again.waitForURL((url) => url.pathname === '/');
  await again.context().close();

  // Leaving the page forgot the generated password.
  await page.goto(`/employees/${added.at(-1)}`);
  await expect(page.getByText(temporary)).toHaveCount(0);
  await expect(page.getByText(employees.setupState.ACTIVE, { exact: true })).toBeVisible();
});

test('resets a forgotten password by email and reports the change by email', async ({
  page,
  browser,
  baseURL,
}) => {
  const person = people.invited;
  expect(invitedPassword, 'the activation test runs first').not.toBe('');
  const visitor = await signedOutPage(browser, String(baseURL));
  await visitor.goto('/forgot-password');
  await visitor.getByLabel(auth.forgotPassword.login).fill(person.email);
  await visitor.getByRole('button', { name: auth.forgotPassword.submit }).click();
  await expect(visitor.getByRole('heading', { name: auth.forgotPassword.sentTitle })).toBeVisible();
  await expect(visitor.getByText(/The link works once, for 60 minutes/)).toBeVisible();

  const reset = await nextMail(page.request, person.email, SUBJECTS.reset);
  await visitor.goto(linkIn(reset.text, '/reset-password'));
  await expect(visitor.getByRole('heading', { name: auth.setPassword.resetTitle })).toBeVisible();
  const chosen = newPassword();
  await choosePassword(visitor, chosen, auth.setPassword.resetSubmit);
  await expect(visitor.getByRole('heading', { name: auth.setPassword.resetDoneTitle })).toBeVisible();

  const changed = await nextMail(page.request, person.email, SUBJECTS.changed);
  expect(changed.text).not.toMatch(/#token=/);

  await submitSignIn(visitor, person.email, chosen);
  await visitor.waitForURL((url) => url.pathname === '/');
  await visitor.context().close();
});

test('copies an activation link that replaces the emailed one', async ({ page, browser, baseURL }) => {
  const person = people.linked;
  const id = await addEmployee(page, person);
  await expect(page.getByText(employees.created.delivery.SENT)).toBeVisible({ timeout: 30_000 });
  const emailed = await nextMail(page.request, person.email, SUBJECTS.invitation);

  await page.goto(`/employees/${id}`);
  await page.getByRole('button', { name: employees.account.copyLink }).click();
  const confirm = page.getByRole('dialog', {
    name: employees.activationLink.title.replace('{name}', nameOf(person)),
  });
  await confirm.getByRole('button', { name: employees.activationLink.confirm }).click();
  const done = page.getByRole('dialog', { name: employees.activationLink.doneTitle });
  const copied = (await done.getByLabel(employees.activationLink.label, { exact: true }).innerText()).trim();
  expect(copied).toMatch(/\/accept-invitation#token=/);
  await done.getByRole('button', { name: 'Close' }).last().click();
  await expect(page.getByText(copied)).toHaveCount(0);
  await expect(page.getByText(employees.delivery.MANUAL, { exact: true })).toBeVisible();

  const visitor = await signedOutPage(browser, String(baseURL));
  await visitor.goto(linkIn(emailed.text, '/accept-invitation'));
  await expect(visitor.getByRole('heading', { name: auth.setPassword.invalidTitle })).toBeVisible();

  const link = new URL(copied);
  await visitor.goto(`${link.pathname}${link.hash}`);
  await choosePassword(visitor, newPassword(), auth.setPassword.invitationSubmit);
  await expect(visitor.getByRole('heading', { name: auth.setPassword.invitationDoneTitle })).toBeVisible();
  // An employee without a dashboard role is sent to the app.
  await expect(
    visitor.getByText(auth.setPassword.invitationDoneAppBody.replace('{login}', person.number)),
  ).toBeVisible();
  await expect(visitor.getByRole('link', { name: auth.setPassword.goToSignIn })).toHaveCount(0);
  await visitor.context().close();
});
