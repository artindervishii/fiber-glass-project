/**
 * Dev-only leave mocks (EXPO_PUBLIC_API_MOCKS=1), shaped like the real contract including its error
 * codes. Requests sent in this session are decided 20 seconds later (annual leave approved, unpaid
 * rejected) so the notification flow can be walked. Deleted before release.
 */
import { addDays } from 'date-fns';

import { defineMocks, json, problem } from '@/api/mocks';
import { MOCK_HOLIDAYS } from '@/features/hours/mocks';
import { parseLocalDate, toIsoDate } from '@/i18n/format';

import { MAX_CERTIFICATE_BYTES, ALLOWED_MIME_TYPES } from './certificates/fileRules';
import type { CreateLeaveRequest, LeaveDocument, LeaveRequest, LeaveType } from './types';

const DECIDE_AFTER_MS = 20_000;
const EMPLOYEE = {
  id: '6f1c2a90-0000-4000-8000-000000002041',
  displayName: 'Arben Krasniqi',
  employeeNumber: 'FG-2041',
};
const REVIEWER = 'Markus Vogel';
const ENTITLEMENT = 26;
const CARRIED_OVER = 2;

const year = new Date().getFullYear();
const d = (month: number, day: number) =>
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
let sequence = 431;

const uploadedDocuments = new Map<string, LeaveDocument>();
/** Requests sent in this dev session; only these get a decision. */
const sessionRequestIds = new Set<string>();

function uuid(): string {
  return globalThis.crypto?.randomUUID?.() ?? `1ea5e000-0000-4000-8000-${String(Date.now()).slice(-12)}`;
}

function isWorkingDay(iso: string): boolean {
  const day = parseLocalDate(iso).getDay();
  return day !== 0 && day !== 6 && !MOCK_HOLIDAYS[iso];
}

function daysBetween(start: string, end: string): string[] {
  const days: string[] = [];
  for (let cursor = parseLocalDate(start); toIsoDate(cursor) <= end; cursor = addDays(cursor, 1)) {
    days.push(toIsoDate(cursor));
  }
  return days;
}

function workingDays(start: string, end: string): number {
  return daysBetween(start, end).filter(isWorkingDay).length;
}

function request(
  partial: Partial<LeaveRequest> & Pick<LeaveRequest, 'type' | 'startDate' | 'endDate' | 'status'>,
): LeaveRequest {
  return {
    id: uuid(),
    employee: EMPLOYEE,
    requestNumber: `L-${year}-0${sequence++}`,
    workingDays: workingDays(partial.startDate, partial.endDate),
    unpaidDays: 0,
    submittedAt: `${partial.startDate}T08:00:00Z`,
    cancellable: partial.status === 'PENDING',
    certificateRequired: partial.type === 'SICK',
    documents: [],
    reviewerName: REVIEWER,
    version: 0,
    ...partial,
  };
}

const requests: LeaveRequest[] = [
  request({
    id: '0b0e0000-0000-4000-8000-0000000000aa',
    type: 'ANNUAL',
    startDate: d(12, 23),
    endDate: d(12, 31),
    status: 'APPROVED',
    note: 'Visiting family in Prishtina over the holidays.',
    decidedAt: `${d(11, 27)}T08:14:00Z`,
    decidedByName: REVIEWER,
    reviewerJobTitle: 'Site Supervisor',
    response: 'Approved. Please hand the splice log to Dardan before the 22nd. Enjoy the holidays!',
    cancellable: true,
    cancellableUntil: d(12, 22),
  }),
  request({
    type: 'ANNUAL',
    startDate: d(12, 4),
    endDate: d(12, 4),
    status: 'PENDING',
    submittedAt: `${d(11, 20)}T16:42:00Z`,
    note: 'Moving to the new flat that day. Dardan covers my splicing shift.',
  }),
  request({
    type: 'ANNUAL',
    startDate: d(8, 3),
    endDate: d(8, 14),
    status: 'APPROVED',
    decidedAt: `${d(7, 10)}T09:00:00Z`,
    decidedByName: REVIEWER,
  }),
  request({ type: 'ANNUAL', startDate: d(10, 12), endDate: d(10, 12), status: 'CANCELLED' }),
  request({
    id: '0b0e0000-0000-4000-8000-0000000000bb',
    type: 'UNPAID',
    startDate: d(6, 19),
    endDate: d(6, 19),
    status: 'REJECTED',
    note: 'Helping my brother move house.',
    decidedAt: `${d(6, 18)}T14:05:00Z`,
    decidedByName: REVIEWER,
    response:
      'Sorry, not possible. Lot 2 is handed over that day and the crew is two short. The Monday after works.',
  }),
  request({
    type: 'SICK',
    startDate: d(3, 9),
    endDate: d(3, 10),
    status: 'APPROVED',
    note: 'Fever since Sunday night. Certificate attached.',
    decidedAt: `${d(3, 9)}T07:40:00Z`,
    decidedByName: REVIEWER,
    response: 'Certificate received. Get well soon, Arben.',
    documents: [
      {
        id: uuid(),
        category: 'MEDICAL_CERTIFICATE',
        contentType: 'application/pdf',
        fileName: 'certificate_09-03.pdf',
        sizeBytes: 430_080,
        uploadedAt: `${d(3, 9)}T05:12:00Z`,
      },
    ],
  }),
];

/** Requests created in this session, decided after a short wait (read by the notification mocks). */
export const mockLeaveDecisions: { request: LeaveRequest; decidedAt: string }[] = [];

function settle(): void {
  for (const item of requests) {
    if (item.status !== 'PENDING' || !sessionRequestIds.has(item.id)) continue;
    if (Date.now() - Date.parse(item.submittedAt) < DECIDE_AFTER_MS) continue;
    const approve = item.type !== 'UNPAID';
    Object.assign(item, {
      status: approve ? 'APPROVED' : 'REJECTED',
      decidedAt: new Date().toISOString(),
      decidedByName: REVIEWER,
      reviewerJobTitle: 'Site Supervisor',
      response: approve ? 'Approved. Enjoy your time off.' : 'Not possible on these days, sorry.',
      cancellable: approve,
      ...(approve ? { cancellableUntil: toIsoDate(addDays(parseLocalDate(item.startDate), -1)) } : {}),
    });
    mockLeaveDecisions.push({ request: item, decidedAt: item.decidedAt as string });
  }
}

function annualDays(status: LeaveRequest['status'], upcoming: boolean | null): number {
  const today = toIsoDate(new Date());
  return requests
    .filter((r) => r.type === 'ANNUAL' && r.status === status && r.startDate.startsWith(String(year)))
    .filter((r) => upcoming === null || (upcoming ? r.endDate >= today : r.endDate < today))
    .reduce((sum, r) => sum + r.workingDays - r.unpaidDays, 0);
}

function balance() {
  settle();
  const used = annualDays('APPROVED', false);
  const planned = annualDays('APPROVED', true);
  const pending = annualDays('PENDING', null);
  const total = ENTITLEMENT + CARRIED_OVER;
  return {
    employeeId: EMPLOYEE.id,
    year,
    entitlementDays: ENTITLEMENT,
    carriedOverDays: CARRIED_OVER,
    carryOverExpiresOn: `${year}-03-31`,
    totalDays: total,
    usedDays: used,
    approvedUpcomingDays: planned,
    pendingDays: pending,
    remainingDays: Math.max(0, total - used - planned - pending),
    version: 0,
  };
}

function preview(type: LeaveType, startDate: string, endDate: string) {
  const days = daysBetween(startDate, endDate);
  const working = days.filter(isWorkingDay);
  const before = balance().remainingDays;
  const shortfall = type === 'ANNUAL' ? Math.max(0, working.length - before) : 0;
  return {
    workingDays: working.length,
    excludedDates: days
      .filter((day) => !isWorkingDay(day))
      .map((day) =>
        MOCK_HOLIDAYS[day]
          ? { date: day, reason: 'HOLIDAY', holidayName: MOCK_HOLIDAYS[day] }
          : { date: day, reason: 'WEEKEND' },
      ),
    balanceBefore: before,
    balanceAfter: type === 'ANNUAL' ? Math.max(0, before - working.length) : before,
    shortfallDays: shortfall,
    ...(shortfall > 0 && before > 0 ? { shortenedEndDate: working[before - 1] } : {}),
    overlapping: requests
      .filter(
        (r) =>
          (r.status === 'PENDING' || r.status === 'APPROVED') &&
          r.startDate <= endDate &&
          r.endDate >= startDate,
      )
      .map((r) => ({ id: r.id, type: r.type, status: r.status, startDate: r.startDate, endDate: r.endDate })),
    certificateRequired: type === 'SICK',
  };
}

const find = (id: string | undefined) => {
  settle();
  return requests.find((r) => r.id === id);
};

export default defineMocks([
  { method: 'GET', path: '/api/v1/me/leave/balance', handle: () => json(200, balance()) },
  {
    method: 'GET',
    path: '/api/v1/me/leave-requests',
    handle: ({ query }) => {
      settle();
      const page = Number(query.get('page') ?? 0);
      const size = Number(query.get('size') ?? 20);
      const sorted = [...requests].sort((a, b) => b.startDate.localeCompare(a.startDate));
      const items = sorted.slice(page * size, page * size + size);
      return json(200, {
        items,
        page,
        size,
        totalItems: sorted.length,
        totalPages: Math.ceil(sorted.length / size),
      });
    },
  },
  {
    method: 'GET',
    path: '/api/v1/me/leave-requests/{id}',
    handle: ({ params }) => {
      const found = find(params.id);
      return found ? json(200, found) : problem(404, 'NOT_FOUND');
    },
  },
  {
    method: 'POST',
    path: '/api/v1/me/leave-requests/preview',
    handle: ({ body }) => {
      const input = body as { type: LeaveType; startDate: string; endDate: string };
      if (input.endDate < input.startDate) return problem(422, 'LEAVE_INVALID_RANGE');
      return json(200, preview(input.type, input.startDate, input.endDate));
    },
  },
  {
    method: 'POST',
    path: '/api/v1/me/leave-requests',
    delayMs: 1200,
    handle: ({ body }) => {
      const input = body as CreateLeaveRequest;
      if (input.endDate < input.startDate) return problem(422, 'LEAVE_INVALID_RANGE');
      const result = preview(input.type, input.startDate, input.endDate);
      if (result.overlapping.length > 0) return problem(409, 'LEAVE_OVERLAP');
      if (result.shortfallDays > 0 && !input.takeShortfallAsUnpaid)
        return problem(422, 'LEAVE_INSUFFICIENT_BALANCE');
      const documents = (input.documentIds ?? [])
        .map((id) => uploadedDocuments.get(id))
        .filter((doc): doc is LeaveDocument => Boolean(doc));
      let due = parseLocalDate(input.endDate);
      do due = addDays(due, 1);
      while (!isWorkingDay(toIsoDate(due)));
      const created = request({
        type: input.type,
        startDate: input.startDate,
        endDate: input.endDate,
        status: 'PENDING',
        submittedAt: new Date().toISOString(),
        unpaidDays: input.takeShortfallAsUnpaid ? result.shortfallDays : 0,
        ...(input.note ? { note: input.note } : {}),
        documents,
        ...(input.type === 'SICK' ? { certificateDueOn: toIsoDate(due) } : {}),
      });
      sessionRequestIds.add(created.id);
      requests.push(created);
      return json(201, created);
    },
  },
  {
    method: 'POST',
    path: '/api/v1/me/leave-requests/{id}/cancel',
    handle: ({ params }) => {
      const found = find(params.id);
      if (!found) return problem(404, 'NOT_FOUND');
      if (!found.cancellable) return problem(409, 'LEAVE_NOT_CANCELLABLE');
      Object.assign(found, { status: 'CANCELLED', cancellable: false });
      return json(200, found);
    },
  },
  {
    method: 'POST',
    path: '/api/v1/me/documents',
    delayMs: 1500,
    handle: ({ body }) => {
      const meta = (body ?? {}) as { sizeBytes?: number; contentType?: string };
      if (!meta.contentType || !ALLOWED_MIME_TYPES.includes(meta.contentType))
        return problem(415, 'DOCUMENT_TYPE_NOT_ALLOWED');
      if ((meta.sizeBytes ?? 0) > MAX_CERTIFICATE_BYTES) return problem(413, 'DOCUMENT_TOO_LARGE');
      const document: LeaveDocument = {
        id: uuid(),
        category: 'MEDICAL_CERTIFICATE',
        contentType: meta.contentType,
        fileName: meta.contentType === 'application/pdf' ? 'certificate.pdf' : 'certificate.jpg',
        sizeBytes: meta.sizeBytes ?? 0,
        uploadedAt: new Date().toISOString(),
      };
      uploadedDocuments.set(document.id, document);
      return json(201, document);
    },
  },
  {
    method: 'POST',
    path: '/api/v1/me/leave-requests/{id}/documents',
    handle: ({ params, body }) => {
      const found = find(params.id);
      const documentId = (body as { documentId?: string } | null)?.documentId;
      const document = documentId ? uploadedDocuments.get(documentId) : undefined;
      if (!found) return problem(404, 'NOT_FOUND');
      if (!document) return problem(400, 'VALIDATION_FAILED', [{ field: 'documentId', code: 'INVALID' }]);
      found.documents = [...found.documents, document];
      return json(200, found);
    },
  },
]);
