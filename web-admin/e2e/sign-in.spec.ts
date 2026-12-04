import { expect, test } from '@playwright/test';
import { auth, pageLanguage, shell, signIn } from './session';

/**
 * Signs in as the dev super admin (FG-0001, dev profile seed) against the real backend, sees the shell and
 * signs out. The company requires two-step sign-in for privileged accounts, so the first run sets it up and
 * keeps the secret in e2e/.auth (gitignored); later runs answer the code step with it.
 */

test('FG-0001 signs in, sees the dashboard shell and signs out', async ({ page }) => {
  await signIn(page);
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
