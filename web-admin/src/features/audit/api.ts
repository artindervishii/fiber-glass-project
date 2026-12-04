import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { components } from '@/api/schema';
import { api, unwrap } from '@/lib/api/client';

export type AuditEvent = components['schemas']['AuditEventResponse'];

/** What the backend filters the audit trail by. Instants are UTC; `to` is exclusive. */
export interface AuditQuery {
  entityType?: string;
  subjectEmployeeId?: string;
  actorUserId?: string;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export const auditKeys = {
  all: ['audit'] as const,
  list: (query: AuditQuery) => ['audit', 'list', query] as const,
  entry: (entryId: string) => ['audit', 'entry', entryId] as const,
  related: (entityType: string, entityId: string) => ['audit', 'related', entityType, entityId] as const,
  employees: (search: string) => ['audit', 'employees', search] as const,
  account: (employeeId: string) => ['audit', 'account', employeeId] as const,
};

/** Number of other entries about the same record shown in an entry's details. */
export const RELATED_SIZE = 6;

export function useAuditEvents(query: AuditQuery, enabled: boolean) {
  return useQuery({
    queryKey: auditKeys.list(query),
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/audit-events', { params: { query }, signal })),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** One entry with all its details (also for entries opened from a link, outside the current page). */
export function useAuditEvent(entryId: string | undefined) {
  return useQuery({
    queryKey: auditKeys.entry(entryId ?? ''),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/audit-events/{auditEventId}', {
          params: { path: { auditEventId: entryId ?? '' } },
          signal,
        }),
      ),
    enabled: Boolean(entryId),
  });
}

/** The newest entries about the same record (one more than shown, as the entry itself is among them). */
export function useRelatedAuditEvents(entry: AuditEvent | undefined) {
  const entityType = entry?.entityType ?? '';
  const entityId = entry?.entityId ?? '';
  return useQuery({
    queryKey: auditKeys.related(entityType, entityId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/audit-events', {
          params: { query: { entityType, entityId, page: 0, size: RELATED_SIZE + 1 } },
          signal,
        }),
      ),
    enabled: Boolean(entityType && entityId),
  });
}

/** Employees for the filters, including those who have left (their entries stay in the trail). */
export function useEmployeeSearch(search: string) {
  return useQuery({
    queryKey: auditKeys.employees(search),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employees', {
          params: { query: { search, page: 0, size: 6, sort: ['lastName,asc'] } },
          signal,
        }),
      ),
    enabled: search.length >= 2,
  });
}

/**
 * The sign-in account of an employee: entries name the account that acted, so "Performed by" filters by its ID.
 * `userId` is absent for employees who never had an account (nothing can have been done by them).
 */
export function useEmployeeAccount(employeeId: string | undefined) {
  return useQuery({
    queryKey: auditKeys.account(employeeId ?? ''),
    queryFn: async ({ signal }) => {
      const employee = await unwrap(
        api.GET('/api/v1/employees/{employeeId}', {
          params: { path: { employeeId: employeeId ?? '' } },
          signal,
        }),
      );
      return { userId: employee.account?.userId };
    },
    enabled: Boolean(employeeId),
    staleTime: Infinity,
  });
}
