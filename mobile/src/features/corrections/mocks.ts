/**
 * Dev-only correction mocks (EXPO_PUBLIC_API_MOCKS=1). A request is decided 15 seconds after it was sent:
 * an end time after 16:00 is rejected with the supervisor's proposal 15:50, anything else approved, so
 * the rejected → "Request again" → approved path can be walked without a backend. Deleted before release.
 */
import { randomUUID } from 'expo-crypto';

import { defineMocks, json, problem } from '@/api/mocks';

import { instantToHhmm, zonedTimeToInstant } from './time';
import type { CreateCorrection, TimeCorrection } from './types';

export const MOCK_TIME_ZONE = 'Europe/Berlin';
const DECIDE_AFTER_MS = 15_000;

/** Corrections created in this dev session; the timesheet mocks read them too. */
export const mockCorrections: TimeCorrection[] = [];
const EMPLOYEE = {
  id: '6f1c2a90-0000-4000-8000-000000002041',
  displayName: 'Arben Krasniqi',
  employeeNumber: 'FG-2041',
};
const REVIEWER = 'Markus Vogel';

function decide(correction: TimeCorrection): void {
  if (correction.status !== 'PENDING' || Date.now() - Date.parse(correction.submittedAt) < DECIDE_AFTER_MS)
    return;
  const end = correction.requested.endAt ? instantToHhmm(correction.requested.endAt, MOCK_TIME_ZONE) : null;
  correction.decidedAt = new Date().toISOString();
  correction.decidedByName = REVIEWER;
  if (end && end > '16:00') {
    correction.status = 'REJECTED';
    correction.response = 'The site log shows the crew left at 15:50, not ' + end + '.';
    correction.reviewerProposal = {
      endAt: zonedTimeToInstant(correction.date, 15 * 60 + 50, MOCK_TIME_ZONE),
    };
  } else {
    correction.status = 'APPROVED';
    correction.response = 'Thanks, corrected.';
  }
}

/** Applies due decisions; called before anything reads the corrections. */
export function settleMockCorrections(): void {
  mockCorrections.forEach(decide);
}

function find(id: string | undefined): TimeCorrection | undefined {
  settleMockCorrections();
  return mockCorrections.find((c) => c.id === id);
}

function workedMinutes(body: CreateCorrection): number | undefined {
  const { startAt, endAt, breakMinutes = 0 } = body.requested;
  if (!startAt || !endAt) return undefined;
  return Math.round((Date.parse(endAt) - Date.parse(startAt)) / 60000) - breakMinutes;
}

export default defineMocks([
  {
    method: 'GET',
    path: '/api/v1/me/time-corrections',
    handle: () => {
      settleMockCorrections();
      const items = [...mockCorrections].reverse();
      return json(200, { items, page: 0, size: 20, totalItems: items.length, totalPages: 1 });
    },
  },
  {
    method: 'GET',
    path: '/api/v1/me/time-corrections/{id}',
    handle: ({ params }) => {
      const correction = find(params.id);
      return correction ? json(200, correction) : problem(404, 'NOT_FOUND');
    },
  },
  {
    method: 'POST',
    path: '/api/v1/me/time-corrections',
    delayMs: 800,
    handle: ({ body }) => {
      const request = body as CreateCorrection | null;
      if (!request?.date || !request.type || !request.reasonCode) {
        return problem(400, 'VALIDATION_FAILED', [{ field: 'reasonCode', code: 'REQUIRED' }]);
      }
      const { startAt, endAt } = request.requested ?? {};
      if (startAt && endAt && Date.parse(endAt) <= Date.parse(startAt)) {
        return problem(422, 'CORRECTION_INVALID', [{ field: 'requested.endAt', code: 'INVALID' }]);
      }
      if (mockCorrections.some((c) => c.date === request.date && c.status === 'PENDING')) {
        return problem(409, 'CONFLICT');
      }
      const minutes = workedMinutes(request);
      const created: TimeCorrection = {
        id: randomUUID(),
        employee: EMPLOYEE,
        date: request.date,
        ...(request.sessionId ? { sessionId: request.sessionId } : {}),
        type: request.type,
        reasonCode: request.reasonCode,
        ...(request.note ? { note: request.note } : {}),
        requested: request.requested,
        ...(minutes !== undefined ? { requestedWorkedMinutes: minutes } : {}),
        status: 'PENDING',
        reviewerName: REVIEWER,
        submittedAt: new Date().toISOString(),
        version: 0,
      };
      mockCorrections.push(created);
      return json(201, created);
    },
  },
  {
    method: 'POST',
    path: '/api/v1/me/time-corrections/preview',
    delayMs: 250,
    handle: ({ body }) => {
      const request = body as CreateCorrection | null;
      if (!request?.date || !request.type || !request.reasonCode) {
        return problem(400, 'VALIDATION_FAILED', [{ field: 'reasonCode', code: 'REQUIRED' }]);
      }
      const { startAt, endAt } = request.requested ?? {};
      if (startAt && endAt && Date.parse(endAt) <= Date.parse(startAt)) {
        return problem(422, 'CORRECTION_INVALID', [{ field: 'requested.endAt', code: 'INVALID' }]);
      }
      return json(200, { currentWorkedMinutes: 0, requestedWorkedMinutes: workedMinutes(request) ?? 0 });
    },
  },
  {
    method: 'POST',
    path: '/api/v1/me/time-corrections/{id}/cancel',
    handle: ({ params }) => {
      const correction = find(params.id);
      if (!correction) return problem(404, 'NOT_FOUND');
      if (correction.status !== 'PENDING') return problem(409, 'CORRECTION_NOT_PENDING');
      correction.status = 'CANCELLED';
      return json(200, correction);
    },
  },
]);
