import { onlineManager } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { installFetch, jsonResponse, problemResponse } from '@/api/__tests__/testServer';
import { clearTestClients, freezeToday, renderScreen } from '@/features/hours/__tests__/renderScreen';

import { CompanyNewsScreen } from '../CompanyNewsScreen';
import type { Announcement } from '../types';

const mockBack = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: mockBack }) }));
jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
}));
jest.mock('@/features/profile/api', () => ({
  useMyProfile: () => ({ data: { timeZone: 'Europe/Berlin', company: { name: 'Fiberglass AA' } } }),
}));

const ID = '5b0c1d2e-3f4a-4b5c-9d6e-7f8091a2b3c4';
const PATH = `GET /api/v1/me/announcements/${ID}`;
const CONFIRM = `POST /api/v1/me/announcements/${ID}/confirm`;

const announcement = (overrides: Partial<Announcement> = {}): Announcement => ({
  id: ID,
  title: 'Gas leak at Lot 4',
  body: 'Stay away from the north trench until the gas company has cleared it.',
  audience: 'EMPLOYEES',
  teams: [],
  priority: 'URGENT',
  confirmationRequested: true,
  publishedAt: '2026-12-04T08:00:00Z',
  publishedByName: 'Markus Vogel',
  ...overrides,
});

beforeEach(() => {
  freezeToday(new Date('2026-12-04T15:00:00Z'));
  mockBack.mockReset();
});
afterEach(() => {
  clearTestClients();
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

describe('CompanyNewsScreen', () => {
  it('shows the priority, who it went to and asks for the confirmation', async () => {
    installFetch({ [PATH]: () => jsonResponse(200, announcement()) });
    await renderScreen(<CompanyNewsScreen id={ID} />);

    expect(await screen.findByText('Gas leak at Lot 4')).toBeTruthy();
    expect(screen.getByTestId('news-priority')).toBeTruthy();
    expect(screen.getByText('Urgent')).toBeTruthy();
    expect(screen.getByText(/· Sent to you$/)).toBeTruthy();
    expect(screen.getByText('Please confirm that you’ve read this.')).toBeTruthy();
    expect(screen.getByText('Confirm I’ve read it')).toBeTruthy();
    expect(screen.queryByTestId('news-got-it')).toBeNull();
  });

  it('shows no chip and no button for a Normal one without a confirmation request', async () => {
    installFetch({
      [PATH]: () =>
        jsonResponse(
          200,
          announcement({ priority: 'NORMAL', confirmationRequested: false, audience: 'ALL' }),
        ),
    });
    await renderScreen(<CompanyNewsScreen id={ID} />);

    expect(await screen.findByText(/· All crews$/)).toBeTruthy();
    expect(screen.queryByTestId('news-priority')).toBeNull();
    expect(screen.queryByTestId('news-confirm')).toBeNull();
    expect(screen.getByTestId('news-got-it')).toBeTruthy();
  });

  it('confirms once and then shows when it was confirmed', async () => {
    let confirmedAt: string | undefined;
    const server = installFetch({
      [PATH]: () => jsonResponse(200, announcement(confirmedAt ? { confirmedAt } : {})),
      [CONFIRM]: () => {
        confirmedAt = '2026-12-04T13:05:00Z';
        return new Response(null, { status: 204 });
      },
    });
    await renderScreen(<CompanyNewsScreen id={ID} />);

    await fireEvent.press(await screen.findByTestId('news-confirm'));

    expect(await screen.findByText('You confirmed reading it today at 14:05.')).toBeTruthy();
    expect(server.count(CONFIRM)).toBe(1);
    expect(screen.queryByTestId('news-confirm')).toBeNull();
    await fireEvent.press(screen.getByTestId('news-got-it'));
    expect(mockBack).toHaveBeenCalled();
  });

  it('says that confirming needs a connection when the phone is offline', async () => {
    installFetch({
      [PATH]: () => jsonResponse(200, announcement()),
      [CONFIRM]: () => {
        throw new TypeError('Network request failed');
      },
    });
    await renderScreen(<CompanyNewsScreen id={ID} />);
    await screen.findByTestId('news-confirm');
    onlineManager.setOnline(false);

    await fireEvent.press(screen.getByTestId('news-confirm'));

    expect(await screen.findByText('You’re offline. Confirming needs a connection.')).toBeTruthy();
    expect(screen.getByTestId('news-confirm')).toBeTruthy();
  });

  it('shows a server refusal through the error texts', async () => {
    installFetch({
      [PATH]: () => jsonResponse(200, announcement()),
      [CONFIRM]: () => problemResponse(404, 'NOT_FOUND'),
    });
    await renderScreen(<CompanyNewsScreen id={ID} />);

    await fireEvent.press(await screen.findByTestId('news-confirm'));

    await waitFor(() => expect(screen.getByTestId('news-confirm-error')).toBeTruthy());
    expect(screen.getByText('This item no longer exists.')).toBeTruthy();
  });
});
