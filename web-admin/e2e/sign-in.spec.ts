import { expect, type Page, test } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import authDe from '../src/i18n/messages/de/auth.json' with { type: 'json' };
import authEn from '../src/i18n/messages/en/auth.json' with { type: 'json' };
import authSq from '../src/i18n/messages/sq/auth.json' with { type: 'json' };
import shellDe from '../src/i18n/messages/de/shell.json' with { type: 'json' };
import shellEn from '../src/i18n/messages/en/shell.json' with { type: 'json' };
import shellSq from '../src/i18n/messages/sq/shell.json' with { type: 'json' };
import { currentStep, totp } from './totp';

/**
 * Signs in as the dev super admin (FG-0001, dev profile seed) against the real backend, sees the shell and
 * signs out. The company requires two-step sign-in for privileged accounts, so the first run sets it up and
 * keeps the secret in e2e/.auth (gitignored); later runs answer the code step with it.
 */

const LOGIN = 'FG-0001';
const PASSWORD = 'fiberglass-dev';
const STATE_FILE = join(dirname(fileURLToPath(import.meta.url)), '.auth', 'fg-0001-totp.json');

const auth = { en: authEn, de: authDe, sq: authSq };
const shell = { en: shellEn, de: shellDe, sq: shellSq };
type Language = keyof typeof shell;

interface TotpState {
  secret: string;
  lastStep: number;
}

function readState(): TotpState | undefined {
  return existsSync(STATE_FILE) ? (JSON.parse(readFileSync(STATE_FILE, 'utf8')) as TotpState) : undefined;
}

function writeState(state: TotpState) {
  mkdirSync(dirname(STATE_FILE), { recursive: true });
  writeFileSync(STATE_FILE, JSON.stringify(state));
}

/** A code the backend has not seen yet: each step works once, one step either side of now is accepted. */
async function freshCode(page: Page, state: TotpState): Promise<{ code: string; step: number }> {
  let step = Math.max(currentStep(), state.lastStep + 1);
  while (step > currentStep() + 1) {
    await page.waitForTimeout(1000);
    step = Math.max(currentStep(), state.lastStep + 1);
  }
  return { code: totp(state.secret, step), step };
}

async function pageLanguage(page: Page): Promise<Language> {
  // The attribute is the formatting locale (en-GB for English); its first part is the app language.
  const tag = await page.locator('html').getAttribute('lang');
  const lang = tag?.split('-')[0];
  if (lang !== 'en' && lang !== 'de' && lang !== 'sq') throw new Error(`Unexpected page language ${tag}`);
  return lang;
}

async function signInWithPassword(page: Page) {
  await page.goto('/sign-in');
  const t = auth[await pageLanguage(page)].signIn;
  await page.getByLabel(t.login).fill(LOGIN);
  await page.getByLabel(t.password, { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: t.submit, exact: true }).click();
  await page.waitForURL((url) => url.pathname !== '/sign-in');
}

async function setUpTwoStep(page: Page) {
  const t = auth[await pageLanguage(page)].twoStepSetup;
  const secretText = page.getByText(/^([A-Z2-7]{4} ?)+[A-Z2-7]{0,4}$/);
  await expect(secretText).toBeVisible();
  const secret = (await secretText.innerText()).replace(/\s/g, '');
  const state = { secret, lastStep: 0 };
  const { code, step } = await freshCode(page, state);
  await page.getByLabel(t.step2).fill(code);
  await page.getByRole('button', { name: t.confirm }).click();
  await expect(page.getByRole('list', { name: t.recoveryListLabel })).toBeVisible();
  writeState({ secret, lastStep: step });
  await page.getByRole('checkbox', { name: t.savedConfirm }).click();
  await page.getByRole('button', { name: t.continue, exact: true }).click();
}

async function answerCodeStep(page: Page) {
  const state = readState();
  if (!state) {
    throw new Error(
      `${LOGIN} already uses two-step sign-in but ${STATE_FILE} is missing. Turn it off for the account in the ` +
        'dev database (delete its user_mfa row) and run again.',
    );
  }
  const t = auth[await pageLanguage(page)].twoStep;
  const { code, step } = await freshCode(page, state);
  await page.getByLabel(t.codeLabel).fill(code);
  await page.getByRole('button', { name: t.submit }).click();
  writeState({ ...state, lastStep: step });
}

test('FG-0001 signs in, sees the dashboard shell and signs out', async ({ page }) => {
  await signInWithPassword(page);
  if (new URL(page.url()).pathname === '/two-step-setup') await setUpTwoStep(page);
  else if (new URL(page.url()).pathname === '/two-step') await answerCodeStep(page);

  await page.waitForURL((url) => url.pathname === '/');
  const t = shell[await pageLanguage(page)];
  const nav = page.getByRole('navigation', { name: t.sidebar.label });
  await expect(nav).toBeVisible();
  await expect(nav.getByRole('link', { name: t.nav.dashboard })).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('link', { name: t.nav.settings })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Clara');

  await page.getByRole('button', { name: t.account.label }).first().click();
  await page.getByRole('menuitem', { name: t.account.signOut }).click();
  await page.waitForURL((url) => url.pathname === '/sign-in');

  await page.goto('/');
  await page.waitForURL((url) => url.pathname === '/sign-in');
});

test('a wrong password is refused without saying which part was wrong', async ({ page }) => {
  await page.goto('/sign-in');
  const t = auth[await pageLanguage(page)].signIn;
  await page.getByLabel(t.login).fill(`e2e-${Date.now()}@example.invalid`);
  await page.getByLabel(t.password, { exact: true }).fill('not-the-password');
  await page.getByRole('button', { name: t.submit, exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: t.invalidTitle })).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in$/);
});
