import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { installFetch, jsonResponse, problemResponse } from '@/api/__tests__/testServer';
import { useToastStore } from '@/components';
import { useSessionStore } from '@/features/auth';
import { clearTestClients, freezeToday, renderScreen } from '@/features/hours/__tests__/renderScreen';
import { setDatabaseForTests } from '@/offline/db';
import { createMemoryDatabase } from '@/offline/__tests__/memoryDb';
import { setOnline } from '@/offline/store';

import { SiteReportEditorScreen } from '../SiteReportEditorScreen';
import type { SiteReportResponse } from '../types';
import { readUnsaved } from '../unsaved';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
}));
jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
}));
jest.mock('@/features/profile/api', () => ({
  useMyProfile: () => ({ data: { timeZone: 'Europe/Berlin' } }),
}));
// Camera, library and file uploads are native; the editor's text and saving are what these tests cover.
jest.mock('../photos', () => ({
  chooseSitePhoto: jest.fn(),
  takeSitePhoto: jest.fn(),
  preparePhoto: jest.fn(),
  uploadSitePhoto: jest.fn(),
  discardPhoto: jest.fn(),
}));
jest.mock('@/features/leave/certificates/pickers', () => ({
  PickerPermissionError: class PickerPermissionError extends Error {},
}));
jest.mock('@/features/leave/certificates/uploader', () => ({ accessToken: jest.fn(async () => 'token') }));
// Measuring and scrolling are native; the tests check which field the editor asks to bring into view.
const mockScrollTo = jest.fn();
jest.mock('../useFieldAnchors', () => ({
  useFieldAnchors: () => ({ anchor: () => () => undefined, scrollTo: mockScrollTo }),
}));

const ID = 'c0000000-0000-4000-8000-000000000001';
const PATH = `/api/v1/me/site-reports/${ID}`;
const SUGGESTIONS = 'GET /api/v1/me/site-reports/activity-suggestions';
const MARKUS = { id: 'emp-1', displayName: 'Markus Vogel', employeeNumber: 'FG-1001' };

function report(overrides: Partial<SiteReportResponse> = {}): SiteReportResponse {
  return {
    id: ID,
    jobSite: { id: 'site-1', name: 'FTTH Leipzig-Gohlis · Lot 3' },
    date: '2026-12-05',
    status: 'DRAFT',
    author: MARKUS,
    quantities: [],
    crew: [
      {
        employee: { id: 'emp-2', displayName: 'Arben Krasniqi', employeeNumber: 'FG-2041' },
        firstStartAt: '2026-12-05T06:00:00Z',
        workedMinutes: 180,
        working: true,
      },
    ],
    crewWorkedMinutes: 180,
    photos: [],
    updatedAt: '2026-12-05T07:00:00Z',
    version: 1,
    ...overrides,
  };
}

async function body(request: Request): Promise<Record<string, unknown>> {
  return (await request.clone().json()) as Record<string, unknown>;
}

let db: ReturnType<typeof createMemoryDatabase>;

beforeEach(() => {
  freezeToday(new Date(2026, 11, 5, 9, 0));
  db = createMemoryDatabase();
  setDatabaseForTests(db);
  setOnline(true);
  useToastStore.setState({ current: null, queue: [] });
  mockScrollTo.mockClear();
  useSessionStore.setState({
    status: 'signedIn',
    user: { id: 'user-1', displayName: 'Markus Vogel', language: 'en' },
  });
});
afterEach(() => {
  clearTestClients();
  setDatabaseForTests(null);
  db.close();
  jest.useRealTimers();
});

describe('site report editor', () => {
  it('saves the draft on its own after a pause in typing', async () => {
    const server = installFetch({
      [`GET ${PATH}`]: () => jsonResponse(200, report()),
      [SUGGESTIONS]: () => jsonResponse(200, { items: ['Pull fibre cable'] }),
      [`PUT ${PATH}`]: async (request) =>
        jsonResponse(200, report({ ...(await body(request)), version: 2 } as Partial<SiteReportResponse>)),
    });
    await renderScreen(<SiteReportEditorScreen id={ID} />);
    await fireEvent.changeText(
      await screen.findByTestId('site-report-workPerformed'),
      'Pulled 120 m of cable',
    );
    expect(server.count(`PUT ${PATH}`)).toBe(0);

    await waitFor(() => expect(server.count(`PUT ${PATH}`)).toBe(1), { timeout: 5000 });
    const put = server.calls.find((call) => call.method === 'PUT');
    expect(await body(put as Request)).toEqual({
      quantities: [],
      version: 1,
      workPerformed: 'Pulled 120 m of cable',
    });
    expect(await screen.findByText('Saved at 09:00')).toBeTruthy();
    expect(readUnsaved('user-1', ID)).toBeNull();
  }, 15_000);

  it('marks what is missing before submitting, then submits and shows the report read-only', async () => {
    const server = installFetch({
      [`GET ${PATH}`]: () => jsonResponse(200, report()),
      [SUGGESTIONS]: () => jsonResponse(200, { items: [] }),
      [`PUT ${PATH}`]: async (request) =>
        jsonResponse(200, report({ ...(await body(request)), version: 2 } as Partial<SiteReportResponse>)),
      [`POST ${PATH}/submit`]: () =>
        jsonResponse(
          200,
          report({
            status: 'SUBMITTED',
            weather: { condition: 'RAIN' },
            workPerformed: 'Trench closed',
            submittedAt: '2026-12-05T08:00:00Z',
            submittedBy: MARKUS,
            version: 3,
          }),
        ),
    });
    await renderScreen(<SiteReportEditorScreen id={ID} />);

    await fireEvent.press(await screen.findByTestId('site-report-submit'));
    expect(screen.getByTestId('site-report-invalid')).toBeTruthy();
    expect(screen.getByTestId('site-report-weather-error')).toBeTruthy();
    // The topmost marked field is brought into view, once.
    expect(mockScrollTo.mock.calls).toEqual([['weather']]);
    expect(screen.queryByTestId('site-report-submit-dialog')).toBeNull();
    expect(server.count(`POST ${PATH}/submit`)).toBe(0);

    await fireEvent.press(screen.getByTestId('site-report-weather-RAIN'));
    await fireEvent.changeText(screen.getByTestId('site-report-workPerformed'), 'Trench closed');
    expect(screen.queryByTestId('site-report-weather-error')).toBeNull();
    expect(mockScrollTo).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('site-report-submit'));
    await fireEvent.press(await screen.findByTestId('site-report-submit-dialog-confirm'));

    expect(await screen.findByTestId('site-report-submitted')).toBeTruthy();
    expect(screen.getByText('Submitted on 5 Dec 2026 at 09:00 by Markus Vogel')).toBeTruthy();
    const submit = server.calls.find((call) => call.method === 'POST');
    expect(await body(submit as Request)).toEqual({ version: 2 });
    const put = server.calls.find((call) => call.method === 'PUT');
    expect(await body(put as Request)).toMatchObject({
      weather: { condition: 'RAIN' },
      workPerformed: 'Trench closed',
    });
    expect(screen.queryByTestId('site-report-save')).toBeNull();
    expect(mockScrollTo).toHaveBeenCalledTimes(1);
  }, 15_000);

  it('brings the field the server marked into view when it refuses the submit', async () => {
    installFetch({
      [`GET ${PATH}`]: () =>
        jsonResponse(200, report({ weather: { condition: 'RAIN' }, workPerformed: 'Trench closed' })),
      [SUGGESTIONS]: () => jsonResponse(200, { items: [] }),
      [`PUT ${PATH}`]: async (request) =>
        jsonResponse(200, report({ ...(await body(request)), version: 2 } as Partial<SiteReportResponse>)),
      [`POST ${PATH}/submit`]: () =>
        jsonResponse(400, {
          type: 'about:blank',
          title: 'Validation failed',
          status: 400,
          code: 'VALIDATION_FAILED',
          reference: 'REF-7',
          fieldErrors: [{ field: 'notes', code: 'TOO_LONG' }],
        }),
    });
    await renderScreen(<SiteReportEditorScreen id={ID} />);

    await fireEvent.press(await screen.findByTestId('site-report-submit'));
    await fireEvent.press(await screen.findByTestId('site-report-submit-dialog-confirm'));

    expect(await screen.findByTestId('site-report-invalid')).toBeTruthy();
    await waitFor(() => expect(mockScrollTo.mock.calls).toEqual([['notes']]));
  });

  it('moves a focused Activity field to the top, so its suggestions open above the keyboard', async () => {
    const server = installFetch({
      [`GET ${PATH}`]: () => jsonResponse(200, report()),
      [SUGGESTIONS]: () => jsonResponse(200, { items: ['Pull fibre cable', 'Trench dug'] }),
    });
    await renderScreen(<SiteReportEditorScreen id={ID} />);
    await fireEvent.press(await screen.findByTestId('site-report-quantity-add'));
    await waitFor(() => expect(server.count(SUGGESTIONS)).toBe(1));
    await act(async () => undefined);
    expect(mockScrollTo).not.toHaveBeenCalled();

    await fireEvent(screen.getByTestId('site-report-quantity-0-activity'), 'focus');

    expect(await screen.findByTestId('site-report-quantity-0-suggestions')).toBeTruthy();
    expect(screen.getByText('Pull fibre cable')).toBeTruthy();
    expect(mockScrollTo).toHaveBeenCalledTimes(1);
    expect(mockScrollTo.mock.calls[0]?.[0]).toMatch(/^quantity\..+\.activity$/);
  });

  it('leaves the screen where it is when the Activity field has no suggestions', async () => {
    installFetch({
      [`GET ${PATH}`]: () => jsonResponse(200, report()),
      [SUGGESTIONS]: () => jsonResponse(200, { items: [] }),
    });
    await renderScreen(<SiteReportEditorScreen id={ID} />);
    await fireEvent.press(await screen.findByTestId('site-report-quantity-add'));

    await fireEvent(screen.getByTestId('site-report-quantity-0-activity'), 'focus');

    expect(screen.queryByTestId('site-report-quantity-0-suggestions')).toBeNull();
    expect(mockScrollTo).not.toHaveBeenCalled();
  });

  it('keeps text typed offline on the phone and brings it back when the report opens again', async () => {
    const server = installFetch({
      [`GET ${PATH}`]: () => jsonResponse(200, report()),
      [SUGGESTIONS]: () => jsonResponse(200, { items: [] }),
    });
    const first = await renderScreen(<SiteReportEditorScreen id={ID} />);
    await screen.findByTestId('site-report-workPerformed');
    await act(async () => setOnline(false));
    expect(screen.getByTestId('site-report-offline')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('site-report-workPerformed'), 'Cable blown in, 300 m');
    expect(screen.getByText('Saved on this phone')).toBeTruthy();
    await waitFor(() => expect(readUnsaved('user-1', ID)?.form.workPerformed).toBe('Cable blown in, 300 m'));
    await first.unmount();

    await renderScreen(<SiteReportEditorScreen id={ID} />);
    expect(await screen.findByTestId('site-report-restored')).toBeTruthy();
    expect(screen.getByTestId('site-report-workPerformed').props.value).toBe('Cable blown in, 300 m');
    expect(server.count(`PUT ${PATH}`)).toBe(0);
    expect(readUnsaved('user-2', ID)).toBeNull();
  });

  it('text typed offline does not silently replace a change made on another phone meanwhile', async () => {
    let version = 1;
    const server = installFetch({
      [`GET ${PATH}`]: () =>
        jsonResponse(200, version === 1 ? report() : report({ notes: 'Other phone', version })),
      [SUGGESTIONS]: () => jsonResponse(200, { items: [] }),
      [`PUT ${PATH}`]: async (request) => {
        const sent = await body(request);
        if (sent.version !== version) return problemResponse(409, 'CONFLICT');
        version += 1;
        return jsonResponse(200, report({ ...sent, version } as Partial<SiteReportResponse>));
      },
    });
    const first = await renderScreen(<SiteReportEditorScreen id={ID} />);
    await screen.findByTestId('site-report-workPerformed');
    await act(async () => setOnline(false));
    await fireEvent.changeText(screen.getByTestId('site-report-workPerformed'), 'Typed offline');
    await waitFor(() => expect(readUnsaved('user-1', ID)?.baseVersion).toBe(1));
    await first.unmount();

    // Meanwhile the report was saved on another phone; this one opens it again online.
    version = 2;
    clearTestClients();
    await act(async () => setOnline(true));
    await renderScreen(<SiteReportEditorScreen id={ID} />);
    expect(await screen.findByTestId('site-report-restored')).toBeTruthy();

    expect(await screen.findByTestId('site-report-conflict', {}, { timeout: 5000 })).toBeTruthy();
    const put = server.calls.filter((call) => call.method === 'PUT')[0];
    expect(await body(put as Request)).toMatchObject({ version: 1, workPerformed: 'Typed offline' });
    expect(version).toBe(2);
    expect(readUnsaved('user-1', ID)?.form.workPerformed).toBe('Typed offline');
  }, 15_000);

  it('after a change on another phone, "Keep my version" saves the typed text over the newer one', async () => {
    let puts = 0;
    let gets = 0;
    const server = installFetch({
      [`GET ${PATH}`]: () => {
        gets += 1;
        return jsonResponse(
          200,
          gets === 1 ? report() : report({ workPerformed: 'Other phone', version: 5 }),
        );
      },
      [SUGGESTIONS]: () => jsonResponse(200, { items: [] }),
      [`PUT ${PATH}`]: async (request) => {
        puts += 1;
        if (puts === 1) return problemResponse(409, 'CONFLICT');
        return jsonResponse(
          200,
          report({ ...(await body(request)), version: 6 } as Partial<SiteReportResponse>),
        );
      },
    });
    await renderScreen(<SiteReportEditorScreen id={ID} />);
    await fireEvent.changeText(await screen.findByTestId('site-report-workPerformed'), 'My text');
    await fireEvent.press(screen.getByTestId('site-report-save'));

    expect(await screen.findByTestId('site-report-conflict')).toBeTruthy();
    expect(readUnsaved('user-1', ID)?.form.workPerformed).toBe('My text');
    // A toast says so once, wherever the user is on the form; typing on doesn't repeat it.
    const toast = useToastStore.getState().current;
    expect(toast).toMatchObject({ tone: 'error', message: 'This report was changed on another phone.' });
    expect(toast?.action?.label).toBe('Keep my version');
    // Saving or submitting again would only meet the same conflict: "Keep my version" is the way on.
    expect(screen.getByTestId('site-report-save')).toBeDisabled();
    expect(screen.getByTestId('site-report-submit')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('site-report-workPerformed'), 'My text, longer');
    expect(useToastStore.getState().queue).toEqual([]);
    await fireEvent.changeText(screen.getByTestId('site-report-workPerformed'), 'My text');
    await fireEvent.press(screen.getByText('Keep my version'));

    await waitFor(() => expect(server.count(`PUT ${PATH}`)).toBe(2));
    const last = server.calls.filter((call) => call.method === 'PUT')[1];
    expect(await body(last as Request)).toEqual({ quantities: [], version: 5, workPerformed: 'My text' });
    await waitFor(() => expect(screen.queryByTestId('site-report-conflict')).toBeNull());
    expect(readUnsaved('user-1', ID)).toBeNull();
  });
});
