import { ApiError } from '@/api';
import { initI18n } from '@/i18n';

import { confirmRequest, incorrectQuestions, unansweredQuestions, withAnswer } from '../confirmation';
import { parseBriefingContent } from '../content';
import { briefingDateLine, confirmedBriefings, dialNumber, pendingBriefings } from '../presentation';
import type { MyBriefingQuestion, MyBriefingResponse } from '../types';

beforeAll(() => {
  initI18n('en');
});

const briefing = (overrides: Partial<MyBriefingResponse>): MyBriefingResponse => ({
  id: 'b-1',
  title: 'Yearly safety instruction 2026',
  dueOn: '2026-12-12',
  status: 'PENDING',
  overdue: false,
  publishedAt: '2026-12-01T08:00:00Z',
  hasQuestions: true,
  hasAttachment: false,
  ...overrides,
});

const questions: MyBriefingQuestion[] = [
  {
    id: 'q1',
    text: 'Where is the first-aid kit?',
    options: [
      { id: 'a', text: 'Van' },
      { id: 'b', text: 'Office' },
    ],
  },
  {
    id: 'q2',
    text: 'Who do you call?',
    options: [
      { id: 'c', text: '112' },
      { id: 'd', text: '110' },
    ],
  },
];

describe('parseBriefingContent', () => {
  it('splits paragraphs on blank lines, keeps line breaks inside one and gathers "- " lines into lists', () => {
    const content =
      'Wear your helmet on site.\nAlways.\r\n\r\nBefore digging:\n- check the plans\n-  call the utility\nThen start.\n\n\n';
    expect(parseBriefingContent(content)).toEqual([
      { kind: 'paragraph', text: 'Wear your helmet on site.\nAlways.' },
      { kind: 'list', lead: 'Before digging:', items: ['check the plans', 'call the utility'] },
      { kind: 'paragraph', text: 'Then start.' },
    ]);
  });

  it('takes only a single line directly above a list as its lead-in', () => {
    const content = [
      'Read this first.',
      'Then sign.',
      '- one',
      '',
      'Splicing',
      '',
      '- two',
      '',
      'Incidents',
      '- three',
      'After.',
      '- four',
    ].join('\n');
    expect(parseBriefingContent(content)).toEqual([
      { kind: 'paragraph', text: 'Read this first.\nThen sign.' },
      { kind: 'list', items: ['one'] },
      { kind: 'paragraph', text: 'Splicing' },
      { kind: 'list', items: ['two'] },
      { kind: 'list', lead: 'Incidents', items: ['three'] },
      { kind: 'list', lead: 'After.', items: ['four'] },
    ]);
  });

  it('treats a dash without a space as text, not a list item', () => {
    expect(parseBriefingContent('-20 °C is too cold')).toEqual([
      { kind: 'paragraph', text: '-20 °C is too cold' },
    ]);
  });
});

describe('confirmation', () => {
  it('sends one answer per answered question in the briefing order', () => {
    const answers = withAnswer(withAnswer({}, 'q2', 'c'), 'q1', 'a');
    expect(confirmRequest(questions, answers)).toEqual({
      answers: [
        { questionId: 'q1', optionId: 'a' },
        { questionId: 'q2', optionId: 'c' },
      ],
    });
    expect(unansweredQuestions(questions, { q2: 'c' })).toEqual(['q1']);
  });

  it('reads the wrong answers from INCORRECT field errors', () => {
    const error = new ApiError({
      kind: 'http',
      status: 400,
      code: 'VALIDATION_FAILED',
      fieldErrors: [
        { field: 'answers.q2', code: 'INCORRECT' },
        { field: 'answers.q1', code: 'REQUIRED' },
      ],
    });
    expect(incorrectQuestions(error)).toEqual(['q2']);
  });

  it('returns null for other errors, so the screen shows a general message', () => {
    expect(incorrectQuestions(new ApiError({ kind: 'http', status: 409, code: 'CONFLICT' }))).toBeNull();
    expect(incorrectQuestions(new ApiError({ kind: 'network' }))).toBeNull();
    expect(
      incorrectQuestions(
        new ApiError({ kind: 'http', status: 400, code: 'VALIDATION_FAILED', fieldErrors: [] }),
      ),
    ).toBeNull();
  });
});

describe('briefing lists', () => {
  it('puts overdue briefings first, then the earliest due date', () => {
    const items = [
      briefing({ id: 'later', dueOn: '2026-12-20' }),
      briefing({ id: 'done', status: 'CONFIRMED', confirmedAt: '2026-12-02T09:00:00Z' }),
      briefing({ id: 'sooner', dueOn: '2026-12-08' }),
      briefing({ id: 'overdue', dueOn: '2026-12-30', overdue: true }),
    ];
    expect(pendingBriefings(items).map((item) => item.id)).toEqual(['overdue', 'sooner', 'later']);
    expect(confirmedBriefings(items).map((item) => item.id)).toEqual(['done']);
  });

  it('shows the due date, or when it was confirmed in the employee time zone', () => {
    expect(briefingDateLine(briefing({}), { language: 'en' })).toBe('Due 12 Dec');
    expect(
      briefingDateLine(briefing({ status: 'CONFIRMED', confirmedAt: '2026-12-04T13:05:00Z' }), {
        language: 'en',
        timeZone: 'Europe/Berlin',
        now: new Date('2026-12-04T15:00:00Z'),
      }),
    ).toBe('Confirmed today at 14:05');
  });

  it('dials digits and a leading plus only', () => {
    expect(dialNumber('+49 341 1234-56')).toBe('+49341123456');
    expect(dialNumber('0341 / 98 76')).toBe('03419876');
    expect(dialNumber('n/a')).toBeNull();
  });
});
