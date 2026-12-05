import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { installFetch, jsonResponse } from '@/api/__tests__/testServer';
import { useToastStore } from '@/components';
import { useSessionStore } from '@/features/auth';
import { clearTestClients, freezeToday, renderScreen } from '@/features/hours/__tests__/renderScreen';
import { setOnline } from '@/offline/store';

import { BriefingDetailScreen } from '../BriefingDetailScreen';
import type { MyBriefingDetailResponse } from '../types';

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
jest.mock('../protectedFile', () => ({ openProtectedFile: jest.fn(), clearViewedFiles: jest.fn() }));

const ID = 'b0000000-0000-4000-8000-000000000001';
const PATH = `/api/v1/me/briefings/${ID}`;

function briefing(overrides: Partial<MyBriefingDetailResponse> = {}): MyBriefingDetailResponse {
  return {
    id: ID,
    title: 'Yearly safety instruction 2026',
    dueOn: '2026-12-12',
    status: 'PENDING',
    overdue: false,
    publishedAt: '2026-12-01T08:00:00Z',
    hasQuestions: true,
    hasAttachment: false,
    content: 'Wear your helmet.\n\n- Check the trench\n- Call before you dig',
    contactPerson: { name: 'Markus Vogel', phone: '+49 341 1234567' },
    questions: [
      {
        id: 'q1',
        text: 'When do you wear a helmet?',
        options: [
          { id: 'q1a', text: 'Always on site' },
          { id: 'q1b', text: 'Only in rain' },
        ],
      },
      {
        id: 'q2',
        text: 'What do you do before digging?',
        options: [
          { id: 'q2a', text: 'Check the plans' },
          { id: 'q2b', text: 'Nothing' },
        ],
      },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  freezeToday(new Date(2026, 11, 5, 9, 0));
  setOnline(true);
  useToastStore.setState({ current: null, queue: [] });
  useSessionStore.setState({
    status: 'signedIn',
    user: { id: 'user-1', displayName: 'Arben', language: 'en' },
  });
});
afterEach(() => {
  clearTestClients();
  jest.useRealTimers();
});

describe('safety briefing', () => {
  it('shows the text with its list, the contact person and the due date', async () => {
    installFetch({
      [`GET ${PATH}`]: () => jsonResponse(200, briefing({ questions: [], hasQuestions: false })),
    });
    await renderScreen(<BriefingDetailScreen id={ID} />);
    expect(await screen.findByText('Yearly safety instruction 2026')).toBeTruthy();
    expect(screen.getByText('Check the trench')).toBeTruthy();
    expect(screen.getByText('Due 12 Dec')).toBeTruthy();
    expect(screen.getByTestId('briefing-call')).toBeTruthy();
  });

  it('asks for every answer, marks the wrong ones from the server and lets the employee try again', async () => {
    let attempt = 0;
    const server = installFetch({
      [`GET ${PATH}`]: () => jsonResponse(200, briefing()),
      [`POST ${PATH}/confirm`]: () => {
        attempt += 1;
        if (attempt === 1) {
          return jsonResponse(400, {
            type: 'about:blank',
            title: 'Validation failed',
            status: 400,
            code: 'VALIDATION_FAILED',
            reference: 'REF-9',
            fieldErrors: [{ field: 'answers.q2', code: 'INCORRECT' }],
          });
        }
        return jsonResponse(200, briefing({ status: 'CONFIRMED', confirmedAt: '2026-12-05T08:30:00Z' }));
      },
    });
    await renderScreen(<BriefingDetailScreen id={ID} />);
    await screen.findByTestId('briefing-confirm');

    await fireEvent.press(screen.getByTestId('briefing-option-q1a'));
    await fireEvent.press(screen.getByTestId('briefing-submit'));
    expect(await screen.findByTestId('briefing-question-q2-required')).toBeTruthy();
    expect(server.count(`POST ${PATH}/confirm`)).toBe(0);

    await fireEvent.press(screen.getByTestId('briefing-option-q2b'));
    await fireEvent.press(screen.getByTestId('briefing-submit'));
    expect(await screen.findByTestId('briefing-question-q2-incorrect')).toBeTruthy();
    expect(screen.getByTestId('briefing-incorrect-summary')).toBeTruthy();
    expect(screen.queryByTestId('briefing-question-q1-incorrect')).toBeNull();
    const sent = await server.calls.find((call) => call.method === 'POST')?.json();
    expect(sent).toEqual({
      answers: [
        { questionId: 'q1', optionId: 'q1a' },
        { questionId: 'q2', optionId: 'q2b' },
      ],
    });

    // Choosing another answer clears the mark and the summary; the second try confirms.
    await fireEvent.press(screen.getByTestId('briefing-option-q2a'));
    expect(screen.queryByTestId('briefing-question-q2-incorrect')).toBeNull();
    expect(screen.queryByTestId('briefing-incorrect-summary')).toBeNull();
    await fireEvent.press(screen.getByTestId('briefing-submit'));
    const confirmed = await screen.findByTestId('briefing-confirmed');
    expect(within(confirmed).getByText('Confirmed today at 09:30')).toBeTruthy();
    expect(screen.queryByTestId('briefing-confirm')).toBeNull();
  });

  it('without questions, needs the box ticked', async () => {
    const server = installFetch({
      [`GET ${PATH}`]: () => jsonResponse(200, briefing({ questions: [], hasQuestions: false })),
      [`POST ${PATH}/confirm`]: () =>
        jsonResponse(
          200,
          briefing({ questions: [], status: 'CONFIRMED', confirmedAt: '2026-12-05T08:30:00Z' }),
        ),
    });
    await renderScreen(<BriefingDetailScreen id={ID} />);
    await fireEvent.press(await screen.findByTestId('briefing-submit'));
    expect(await screen.findByText('Tick the box to confirm.')).toBeTruthy();
    expect(server.count(`POST ${PATH}/confirm`)).toBe(0);

    await fireEvent.press(screen.getByTestId('briefing-checkbox'));
    await fireEvent.press(screen.getByTestId('briefing-submit'));
    await waitFor(() => expect(server.count(`POST ${PATH}/confirm`)).toBe(1));
    expect(await screen.findByTestId('briefing-confirmed')).toBeTruthy();
  });

  it('offline, keeps the answers but cannot confirm', async () => {
    installFetch({ [`GET ${PATH}`]: () => jsonResponse(200, briefing()) });
    await renderScreen(<BriefingDetailScreen id={ID} />);
    await screen.findByTestId('briefing-confirm');
    setOnline(false);
    expect(await screen.findByTestId('briefing-offline')).toBeTruthy();
    expect(screen.getByTestId('briefing-submit').props.accessibilityState?.disabled).toBe(true);
  });
});
