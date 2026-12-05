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
import siteReports from '../src/i18n/messages/en/siteReports.json' with { type: 'json' };
import { currentStep, totp } from './totp';

/**
 * The dashboard's site reports against the real backend (dev profile), on the reports the supervisor FG-1001 already
 * has (the dev seed writes a draft and two submitted ones), and leaving them as they were:
 * - FG-1001 adds two photos to their draft through the app API, finds the draft in the dashboard and pages through
 *   the photos; the photos are deleted again afterwards.
 * - The administrator FG-9005 reopens a submitted report; FG-1001 submits it again afterwards. FG-9005 signs in with
 *   two-step codes from the secret in e2e/.auth (gitignored), shared with the W5 spec; without it this part is
 *   skipped.
 * Reopening leaves its trace (reopened by, audit entry), as any reopening does.
 */

const BACKEND = process.env.BACKEND_URL ?? 'http://localhost:8080';
const PASSWORD = 'fiberglass-dev';
const SUPERVISOR = 'FG-1001';
const ADMIN = 'FG-9005';
const ADMIN_STATE = join(dirname(fileURLToPath(import.meta.url)), '.auth', 'w5-fg-9005-totp.json');

/** A 16 × 12 PNG (sky over ground): a real image the backend can read, small enough to keep dev storage tidy. */
const PHOTO = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAMCAIAAADkharWAAAAG0lEQVR4nGPIm7aPJMQwqoEmGqIC3EhCg1ADAHTNHRBcIBYCAAAAAElFTkSuQmCC',
  'base64',
);

test.describe.configure({ mode: 'serial', timeout: 90_000 });

interface Report {
  id: string;
  jobSite: { id: string; name: string };
  date: string;
  status: 'DRAFT' | 'SUBMITTED';
  photos: { id: string }[];
  version: number;
}

let backend: APIRequestContext;
/** FG-1001's app session, as the app sends it. */
let supervisor: { Authorization: string };

async function myReports(): Promise<Report[]> {
  const response = await backend.get('/api/v1/me/site-reports', {
    headers: supervisor,
    params: { size: 50 },
  });
  expect(response.status(), `site reports of ${SUPERVISOR}`).toBe(200);
  return ((await response.json()) as { items: Report[] }).items;
}

async function myReport(id: string): Promise<Report> {
  const response = await backend.get(`/api/v1/me/site-reports/${id}`, { headers: supervisor });
  expect(response.status(), `site report ${id}`).toBe(200);
  return (await response.json()) as Report;
}

async function signInWithPassword(page: Page, login: string) {
  await page.goto('/sign-in');
  await page.getByLabel(auth.signIn.login).fill(login);
  await page.getByLabel(auth.signIn.password, { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: auth.signIn.submit, exact: true }).click();
  await page.waitForURL((url) => url.pathname !== '/sign-in');
}

test.beforeAll(async () => {
  backend = await apiRequest.newContext({ baseURL: BACKEND });
  const response = await backend.post('/api/v1/auth/login', {
    data: { login: SUPERVISOR, password: PASSWORD, deviceId: 'x3-e2e-fg-1001', deviceName: 'X3 e2e' },
  });
  expect(response.status(), `mobile sign-in of ${SUPERVISOR}`).toBe(200);
  supervisor = {
    Authorization: `Bearer ${((await response.json()) as { accessToken: string }).accessToken}`,
  };
});

test.afterAll(async () => {
  await backend?.dispose();
});

test.describe('as a supervisor', () => {
  let draft: Report;
  const added: string[] = [];

  test.beforeAll(async () => {
    const found = (await myReports()).find((report) => report.status === 'DRAFT');
    if (!found)
      throw new Error(`${SUPERVISOR} has no draft site report to add photos to (the dev seed writes one)`);
    for (const position of [1, 2]) {
      const response = await backend.post(`/api/v1/me/site-reports/${found.id}/photos`, {
        headers: supervisor,
        params: { caption: `E2E photo ${position}` },
        multipart: { file: { name: `e2e-site-${position}.png`, mimeType: 'image/png', buffer: PHOTO } },
      });
      expect(response.status(), 'upload a photo').toBe(201);
      added.push(((await response.json()) as { id: string }).id);
    }
    draft = await myReport(found.id);
  });

  test.afterAll(async () => {
    for (const photoId of added) {
      const response = await backend.delete(`/api/v1/me/site-reports/${draft?.id}/photos/${photoId}`, {
        headers: supervisor,
      });
      expect(response.ok(), `delete test photo ${photoId}`).toBe(true);
    }
  });

  test('finds the draft in the list and pages through its photos', async ({ page }) => {
    await signInWithPassword(page, SUPERVISOR);
    await page.waitForURL((url) => url.pathname === '/');

    await page.goto(`/site-reports?site=${draft.jobSite.id}&status=DRAFT`);
    await expect(page.getByRole('heading', { level: 1, name: siteReports.title })).toBeVisible();
    const row = page.getByRole('row').filter({ has: page.locator(`time[datetime="${draft.date}"]`) });
    await expect(row).toHaveCount(1);
    await expect(row.getByText(siteReports.status.DRAFT)).toBeVisible();
    await row.click();

    await page.waitForURL(`**/site-reports/${draft.id}`);
    await expect(page.getByRole('heading', { level: 1, name: draft.jobSite.name })).toBeVisible();
    await expect(page.getByText(siteReports.detail.draftTitle)).toBeVisible();
    await expect(page.getByRole('button', { name: siteReports.detail.downloadPdf })).toBeVisible();
    // A supervisor reads reports; reopening is for administrators (and a draft has nothing to reopen).
    await expect(page.getByRole('button', { name: siteReports.detail.reopen, exact: true })).toHaveCount(0);

    // The draft may hold photos of its own; the two test photos are next to each other in upload order.
    const total = draft.photos.length;
    const first = draft.photos.findIndex((photo) => photo.id === added[0]) + 1;
    const second = draft.photos.findIndex((photo) => photo.id === added[1]) + 1;
    expect(second, 'the test photos in upload order').toBe(first + 1);

    await page.getByRole('button', { name: `Open photo ${second}: E2E photo 2` }).click();
    const lightbox = page.getByRole('dialog');
    await expect(lightbox.getByRole('heading', { name: `Photo ${second} of ${total}` })).toBeVisible();
    await expect(lightbox.getByRole('img', { name: `Site photo ${second}: E2E photo 2` })).toBeVisible();
    await expect(lightbox.getByText(/^Uploaded by /)).toBeVisible();

    await page.keyboard.press('ArrowLeft');
    await expect(lightbox.getByRole('heading', { name: `Photo ${first} of ${total}` })).toBeVisible();
    await expect(lightbox.getByText('E2E photo 1', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(lightbox).toBeHidden();
    await expect(page.getByRole('button', { name: `Open photo ${first}: E2E photo 1` })).toBeFocused();
  });
});

interface TotpState {
  secret: string;
  lastStep: number;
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

test.describe('as an administrator', () => {
  let context: BrowserContext | undefined;
  let page: Page;
  let submitted: Report;

  test.beforeAll(async ({ browser }) => {
    test.skip(!existsSync(ADMIN_STATE), `${ADMIN_STATE} is missing: FG-9005's two-step secret is needed`);
    const found = (await myReports()).find((report) => report.status === 'SUBMITTED');
    if (!found)
      throw new Error(`${SUPERVISOR} has no submitted site report to reopen (the dev seed writes two)`);
    submitted = found;

    context = await browser.newContext();
    page = await context.newPage();
    await signInWithPassword(page, ADMIN);
    await page.waitForURL((url) => url.pathname === '/two-step');
    const state = JSON.parse(readFileSync(ADMIN_STATE, 'utf8')) as TotpState;
    const { code, step } = await freshCode(state);
    await page.getByLabel(auth.twoStep.codeLabel).fill(code);
    await page.getByRole('button', { name: auth.twoStep.submit }).click();
    writeFileSync(ADMIN_STATE, JSON.stringify({ ...state, lastStep: step }));
    await page.waitForURL((url) => url.pathname === '/');
  });

  test.afterAll(async () => {
    await context?.close();
    if (!submitted) return;
    // Back to submitted, as the author would do after the reopening.
    const report = await myReport(submitted.id);
    if (report.status === 'DRAFT') {
      const response = await backend.post(`/api/v1/me/site-reports/${report.id}/submit`, {
        headers: supervisor,
        data: { version: report.version },
      });
      expect(response.status(), 'submit the reopened report again').toBe(200);
    }
  });

  test('reopens a submitted report after confirming', async () => {
    await page.goto(`/site-reports/${submitted.id}`);
    await expect(page.getByRole('heading', { level: 1, name: submitted.jobSite.name })).toBeVisible();

    await page.getByRole('button', { name: siteReports.detail.reopen, exact: true }).click();
    const confirm = page.getByRole('alertdialog').or(page.getByRole('dialog'));
    await expect(confirm.getByText(siteReports.detail.reopenDialog.title)).toBeVisible();
    await confirm.getByRole('button', { name: siteReports.detail.reopenDialog.confirm }).click();

    await expect(page.getByText(siteReports.detail.reopened)).toBeVisible();
    await expect(page.getByText(siteReports.detail.reopenedDraftTitle)).toBeVisible();
    await expect(page.getByRole('button', { name: siteReports.detail.reopen, exact: true })).toHaveCount(0);
  });
});
