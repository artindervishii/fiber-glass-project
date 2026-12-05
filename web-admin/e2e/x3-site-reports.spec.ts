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
 * The dashboard's site reports against the real backend (dev profile). The supervisor FG-1001 first prepares the
 * report the way the app does: today's report on one of their job sites (created, or the one earlier runs left),
 * filled in, with a photo, and submitted. Then FG-1001 finds it in the dashboard and pages through its photos, and
 * the administrator FG-9005 reopens it; the next run submits it again. FG-9005 signs in with two-step codes from
 * the secret in e2e/.auth (gitignored), shared with the W5 spec; without that file the reopen test is skipped.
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

let backend: APIRequestContext;

interface Report {
  id: string;
  jobSite: { id: string; name: string };
  date: string;
  status: 'DRAFT' | 'SUBMITTED';
  photos: { id: string }[];
  version: number;
}

let report: Report;

async function supervisorToken(): Promise<string> {
  const response = await backend.post('/api/v1/auth/login', {
    data: { login: SUPERVISOR, password: PASSWORD, deviceId: 'x3-e2e-fg-1001', deviceName: 'X3 e2e' },
  });
  expect(response.status(), `mobile sign-in of ${SUPERVISOR}`).toBe(200);
  return ((await response.json()) as { accessToken: string }).accessToken;
}

/** Today in the supervisor's time zone, the day the app writes a report for. */
function today(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Today's submitted report with at least one photo on FG-1001's first job site, as the app would send it. */
async function prepareReport(): Promise<Report> {
  const headers = { Authorization: `Bearer ${await supervisorToken()}` };
  const me = (await (await backend.get('/api/v1/me', { headers })).json()) as { timeZone: string };
  const sitesResponse = await backend.get('/api/v1/me/job-sites', { headers });
  expect(sitesResponse.status(), 'job sites of the supervisor').toBe(200);
  const sites = (await sitesResponse.json()) as { id: string; assignedToday: boolean }[];
  const site = sites.find((candidate) => candidate.assignedToday) ?? sites[0];
  if (!site) throw new Error(`${SUPERVISOR} has no job site to write a report for`);

  const created = await backend.post('/api/v1/me/site-reports', {
    headers,
    data: { jobSiteId: site.id, date: today(me.timeZone) },
  });
  expect([200, 201], 'create or reuse today’s report').toContain(created.status());
  let current = (await created.json()) as Report;
  if (current.status === 'SUBMITTED' && current.photos.length > 0) return current;
  expect(current.status, 'a report without photos can only be completed as a draft').toBe('DRAFT');

  const updated = await backend.put(`/api/v1/me/site-reports/${current.id}`, {
    headers,
    data: {
      weather: { condition: 'CLOUDY', temperatureC: 6 },
      workPerformed: 'E2E: trench and blown fibre for the site report test.',
      quantities: [{ activity: 'Trench (open construction)', quantity: 12.5, unit: 'METER' }],
      version: current.version,
    },
  });
  expect(updated.status(), 'fill in the draft').toBe(200);
  current = (await updated.json()) as Report;

  if (current.photos.length === 0) {
    const photo = await backend.post(`/api/v1/me/site-reports/${current.id}/photos`, {
      headers,
      multipart: {
        file: { name: 'e2e-site.png', mimeType: 'image/png', buffer: PHOTO },
        caption: 'E2E photo',
      },
    });
    expect(photo.status(), 'upload a photo').toBe(201);
    const refreshed = await backend.get(`/api/v1/me/site-reports/${current.id}`, { headers });
    current = (await refreshed.json()) as Report;
  }

  const submitted = await backend.post(`/api/v1/me/site-reports/${current.id}/submit`, {
    headers,
    data: { version: current.version },
  });
  expect(submitted.status(), 'submit the report').toBe(200);
  return (await submitted.json()) as Report;
}

async function signInWithPassword(page: Page, login: string) {
  await page.goto('/sign-in');
  await page.getByLabel(auth.signIn.login).fill(login);
  await page.getByLabel(auth.signIn.password, { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: auth.signIn.submit, exact: true }).click();
  await page.waitForURL((url) => url.pathname !== '/sign-in');
}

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

test.beforeAll(async () => {
  backend = await apiRequest.newContext({ baseURL: BACKEND });
  report = await prepareReport();
});

test.afterAll(async () => {
  await backend.dispose();
});

test('a supervisor finds the report in the list and pages through its photos', async ({ page }) => {
  await signInWithPassword(page, SUPERVISOR);
  await page.waitForURL((url) => url.pathname === '/');

  await page.goto(`/site-reports?site=${report.jobSite.id}&from=${report.date}&to=${report.date}`);
  await expect(page.getByRole('heading', { level: 1, name: siteReports.title })).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: report.jobSite.name });
  await expect(row).toHaveCount(1);
  await expect(row.getByText(siteReports.status.SUBMITTED)).toBeVisible();
  await row.click();

  await page.waitForURL(`**/site-reports/${report.id}`);
  await expect(page.getByRole('heading', { level: 1, name: report.jobSite.name })).toBeVisible();
  await expect(page.getByRole('button', { name: siteReports.detail.downloadPdf })).toBeVisible();
  // A supervisor reads reports; reopening is for administrators.
  await expect(page.getByRole('button', { name: siteReports.detail.reopen, exact: true })).toHaveCount(0);

  const firstThumbnail = page.getByRole('button', { name: /^Open photo 1\b/ });
  await firstThumbnail.click();
  const lightbox = page.getByRole('dialog');
  const total = report.photos.length;
  await expect(lightbox.getByRole('heading', { name: `Photo 1 of ${total}` })).toBeVisible();
  await expect(lightbox.getByRole('img')).toBeVisible();
  if (total > 1) {
    await page.keyboard.press('ArrowRight');
    await expect(lightbox.getByRole('heading', { name: `Photo 2 of ${total}` })).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(lightbox.getByRole('heading', { name: `Photo 1 of ${total}` })).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(lightbox).toBeHidden();
  await expect(firstThumbnail).toBeFocused();
});

test.describe('as an administrator', () => {
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    test.skip(!existsSync(ADMIN_STATE), `${ADMIN_STATE} is missing: FG-9005's two-step secret is needed`);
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
  });

  test('reopens a submitted report after confirming', async () => {
    await page.goto(`/site-reports/${report.id}`);
    await expect(page.getByRole('heading', { level: 1, name: report.jobSite.name })).toBeVisible();

    await page.getByRole('button', { name: siteReports.detail.reopen, exact: true }).click();
    const confirm = page.getByRole('alertdialog').or(page.getByRole('dialog'));
    await expect(confirm.getByText(siteReports.detail.reopenDialog.title)).toBeVisible();
    await confirm.getByRole('button', { name: siteReports.detail.reopenDialog.confirm }).click();

    await expect(page.getByText(siteReports.detail.reopened)).toBeVisible();
    await expect(page.getByText(siteReports.detail.reopenedDraftTitle)).toBeVisible();
    await expect(page.getByRole('button', { name: siteReports.detail.reopen, exact: true })).toHaveCount(0);
  });
});
