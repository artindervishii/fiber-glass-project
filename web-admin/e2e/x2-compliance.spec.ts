import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import briefings from '../src/i18n/messages/en/briefings.json' with { type: 'json' };
import notifications from '../src/i18n/messages/en/notifications.json' with { type: 'json' };
import qualifications from '../src/i18n/messages/en/qualifications.json' with { type: 'json' };
import shell from '../src/i18n/messages/en/shell.json' with { type: 'json' };
import { signIn } from './session';

/**
 * Qualifications and safety briefings against the real backend (dev profile seed), signed in as FG-9004 (admin,
 * two-step secret in e2e/.auth, gitignored). Every run makes its own type, record and briefing (named with the run
 * time), and sends its briefing only to Arben Krasniqi (FG-2041), so it never notifies the whole seed. Afterwards it
 * removes them again through the API, so the dev dashboard doesn't fill up with test rows.
 */

const RUN = Date.now();
const TYPE_PREFIX = 'E2E working at heights ';
const BRIEFING_PREFIX = 'E2E ladder safety ';
const TYPE = `${TYPE_PREFIX}${RUN}`;
const BRIEFING = `${BRIEFING_PREFIX}${RUN}`;
const ARBEN = 'Arben Krasniqi';

// Serial: one sign-in for the file (a two-step code works once). Routes compile on first visit on a dev server.
test.describe.configure({ mode: 'serial', timeout: 90_000 });

let context: BrowserContext;
let page: Page;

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
  await signIn(page);
  await context.addCookies(english);
  await page.reload();
});

test.afterAll(async () => {
  await removeTestData();
  await context.close();
});

/**
 * A backend call through the dashboard server, made from the page so it carries the session cookies and the
 * dashboard's Origin like the app's own requests (and resolves *.localhost hosts the way the browser does).
 */
async function backend<T = unknown>(method: 'GET' | 'POST' | 'DELETE', path: string): Promise<T> {
  const answer = await page.evaluate(
    async ([verb, url]) => {
      const response = await fetch(url, { method: verb });
      const text = await response.text();
      return {
        status: response.status,
        ok: response.ok,
        body: text ? (JSON.parse(text) as unknown) : undefined,
      };
    },
    [method, `/api/backend/api/v1${path}`] as const,
  );
  expect(answer.ok, `${method} ${path} answered ${answer.status}`).toBe(true);
  return answer.body as T;
}

/**
 * Deletes the test types with their records and archives the test briefings (briefings can't be deleted). It goes
 * by this spec's name prefixes, so it also clears what an earlier, interrupted run left behind.
 */
async function removeTestData() {
  const types = await backend<{ id: string; name: string }[]>(
    'GET',
    '/qualification-types?includeInactive=true',
  );
  for (const type of types.filter((candidate) => candidate.name.startsWith(TYPE_PREFIX))) {
    const records = await backend<{ items: { id: string }[] }>(
      'GET',
      `/qualifications?typeId=${type.id}&size=100`,
    );
    for (const record of records.items) await backend('DELETE', `/qualifications/${record.id}`);
    await backend('DELETE', `/qualification-types/${type.id}`);
  }
  const query = new URLSearchParams({ q: BRIEFING_PREFIX.trim(), size: '100' });
  const list = await backend<{ items: { id: string; title: string; status: string }[] }>(
    'GET',
    `/briefings?${query.toString()}`,
  );
  for (const briefing of list.items) {
    if (briefing.title.startsWith(BRIEFING_PREFIX) && briefing.status !== 'ARCHIVED') {
      await backend('POST', `/briefings/${briefing.id}/archive`);
    }
  }
}

/** Opens a day picker and chooses today, the day marked as the current date. */
async function pickToday(trigger: ReturnType<Page['getByLabel']>) {
  await trigger.click();
  await page.locator('button[data-day][aria-current="date"]').click();
}

test('the sidebar opens both compliance sections', async () => {
  const nav = page.getByRole('navigation', { name: shell.sidebar.label });
  await nav.getByRole('link', { name: shell.nav.qualifications }).click();
  await expect(page.getByRole('heading', { level: 1, name: qualifications.title })).toBeVisible();
  await nav.getByRole('link', { name: shell.nav.safetyBriefings }).click();
  await expect(page.getByRole('heading', { level: 1, name: briefings.title })).toBeVisible();
});

test('creates a qualification type', async () => {
  await page.goto('/qualifications/types');
  await page.getByRole('button', { name: qualifications.types.add }).click();
  const dialog = page.getByRole('dialog', { name: qualifications.types.addTitle });
  await dialog.getByLabel(qualifications.types.form.name).fill(TYPE);
  await dialog.getByLabel(qualifications.types.form.validity).fill('12');
  await dialog.getByRole('button', { name: qualifications.types.add }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('cell', { name: TYPE })).toBeVisible();
});

test('records the qualification for an employee with the suggested expiry', async () => {
  await page.goto('/qualifications');
  await page.getByRole('button', { name: qualifications.actions.addQualification }).click();
  const dialog = page.getByRole('dialog', { name: qualifications.dialog.addTitle });

  await dialog.getByLabel(qualifications.fields.employee).click();
  await page.getByRole('searchbox', { name: qualifications.employeePicker.search }).fill('FG-2041');
  await page.getByRole('option', { name: new RegExp(ARBEN) }).click();
  await dialog.getByLabel(qualifications.fields.type).click();
  await page.getByRole('option', { name: TYPE }).click();
  await pickToday(dialog.getByLabel(qualifications.fields.issuedOn));
  // Twelve months of validity fill the expiry in.
  await expect(dialog.getByText(/Filled in from the type's validity of 12 months/)).toBeVisible();
  await dialog.getByLabel(qualifications.fields.certificateNumber).fill(`E2E-${RUN}`);
  await dialog.getByRole('button', { name: qualifications.actions.add, exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('searchbox', { name: qualifications.filters.search }).fill(`E2E-${RUN}`);
  const row = page.getByRole('row', { name: new RegExp(TYPE) });
  await expect(row).toBeVisible();
  await expect(row.getByText(qualifications.status.VALID)).toBeVisible();
});

test('creates a briefing with a question and publishes it to one employee', async () => {
  await page.goto('/safety-briefings/new');
  await page.getByLabel(briefings.form.title, { exact: true }).fill(BRIEFING);
  await page
    .getByLabel(briefings.form.content, { exact: true })
    .fill('Use three points of contact.\n\n- Check the feet\n- Never stand on the top step');
  await expect(
    page.getByRole('region', { name: briefings.form.preview }).getByText('Check the feet'),
  ).toBeVisible();

  await page.getByRole('radio', { name: briefings.form.contactOther }).click();
  await page.getByLabel(briefings.form.contactName, { exact: true }).fill('Sabine Krüger');

  await page.getByRole('radio', { name: briefings.audience.EMPLOYEES }).click();
  await page.getByRole('button', { name: notifications.compose.addEmployee }).click();
  await page.getByRole('searchbox', { name: notifications.compose.searchEmployee }).fill('FG-2041');
  await page.getByRole('button', { name: new RegExp(ARBEN) }).click();
  await page.keyboard.press('Escape');

  await pickToday(page.getByLabel(briefings.form.dueOn));

  await page.getByRole('button', { name: briefings.form.addQuestion }).click();
  await page.getByLabel(briefings.form.questionText, { exact: true }).fill('How many points of contact?');
  await page.getByLabel('Answer 1', { exact: true }).fill('Two');
  await page.getByLabel('Answer 2', { exact: true }).fill('Three');
  await page.getByRole('radio', { name: 'Answer 2 is correct' }).click();

  await page.getByRole('button', { name: briefings.actions.saveDraft }).first().click();
  await page.waitForURL(/\/safety-briefings\/[^/]+\/edit$/);

  await page.getByRole('button', { name: briefings.actions.publish }).first().click();
  const confirm = page.getByRole('dialog', { name: briefings.publish.title });
  await confirm.getByRole('button', { name: 'Publish to 1 person' }).click();
  await page.waitForURL(/\/safety-briefings\/[^/]+$/);

  await expect(page.getByRole('heading', { level: 1, name: BRIEFING })).toBeVisible();
  const recipients = page.getByRole('table', { name: briefings.recipients.title });
  await expect(recipients.getByRole('row', { name: new RegExp(ARBEN) })).toBeVisible();
  await expect(page.getByRole('button', { name: briefings.actions.proof })).toBeVisible();
});
