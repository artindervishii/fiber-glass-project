import { isApiError } from '@/api';

import type { BriefingConfirmRequest, MyBriefingQuestion } from './types';

/** Chosen option per question id. */
export type Answers = Readonly<Record<string, string>>;

const ANSWER_FIELD = /^answers\.(.+)$/;

/** The request body: one answer per question, in the briefing's order. */
export function confirmRequest(
  questions: readonly MyBriefingQuestion[],
  answers: Answers,
): BriefingConfirmRequest {
  return {
    answers: questions.flatMap((question) => {
      const optionId = answers[question.id];
      return optionId ? [{ questionId: question.id, optionId }] : [];
    }),
  };
}

/** Questions without an answer yet. */
export function unansweredQuestions(questions: readonly MyBriefingQuestion[], answers: Answers): string[] {
  return questions.filter((question) => !answers[question.id]).map((question) => question.id);
}

/**
 * Questions the server marked wrong (`VALIDATION_FAILED`, `answers.<questionId>` / `INCORRECT`). Null when
 * the error is something else (offline, archived briefing, …), so the screen shows a general message.
 */
export function incorrectQuestions(error: unknown): string[] | null {
  if (!isApiError(error) || error.code !== 'VALIDATION_FAILED') return null;
  const ids = error.fieldErrors.flatMap((fieldError) => {
    const match = ANSWER_FIELD.exec(fieldError.field);
    return match?.[1] && fieldError.code === 'INCORRECT' ? [match[1]] : [];
  });
  return ids.length > 0 ? ids : null;
}

/** Changing an answer clears that question's "wrong" mark; the others stay until the next try. */
export function withAnswer(answers: Answers, questionId: string, optionId: string): Answers {
  return { ...answers, [questionId]: optionId };
}
