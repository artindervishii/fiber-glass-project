'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@/api/schema';
import { api, unwrap } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import { type PageRequest, pageParams } from '@/lib/api/pagination';

export type EmployeeSummary = components['schemas']['EmployeeSummaryResponse'];
export type Employee = components['schemas']['EmployeeResponse'];
export type CreateEmployee = components['schemas']['CreateEmployeeRequest'];
export type UpdateEmployee = components['schemas']['UpdateEmployeeRequest'];
export type EmployeeCreated = components['schemas']['EmployeeCreatedResponse'];
export type Invitation = components['schemas']['InvitationResponse'];
export type SendInvitation = components['schemas']['SendInvitationRequest'];
export type SetupState = NonNullable<EmployeeSummary['setupState']>;
export type DeliveryStatus = Invitation['deliveryStatus'];
export type PasswordReset = components['schemas']['PasswordResetResponse'];
export type Role = components['schemas']['RoleResponse'];
export type WorkSchedule = components['schemas']['WorkScheduleResponse'];
export type ActivityEntry = components['schemas']['ActivityEntryResponse'];
export type EmployeeDocument = components['schemas']['EmployeeDocumentResponse'];
export type DocumentCategory = EmployeeDocument['category'];
export type TimeCorrection = components['schemas']['TimeCorrectionResponse'];
export type LeaveRequest = components['schemas']['LeaveRequestResponse'];
export type LeaveBalance = components['schemas']['LeaveBalanceResponse'];

export const EMPLOYEE_SORT_FIELDS = ['lastName', 'firstName', 'employeeNumber'] as const;
export type EmployeeSortField = (typeof EMPLOYEE_SORT_FIELDS)[number];

export const DOCUMENT_CATEGORIES: readonly DocumentCategory[] = [
  'CONTRACT',
  'SAFETY',
  'QUALIFICATION',
  'MEDICAL_CERTIFICATE',
  'OTHER',
];

/** Files the backend takes for documents: JPEG, PNG, HEIC or PDF, at most 10 MB. */
export const DOCUMENT_ACCEPT = 'application/pdf,image/jpeg,image/png,image/heic,.heic';
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

export const INVITATION_FILTERS = ['PENDING', 'EXPIRED', 'ACCEPTED', 'REVOKED', 'NONE'] as const;
export type InvitationFilter = (typeof INVITATION_FILTERS)[number];

export interface EmployeeListQuery extends PageRequest<EmployeeSortField> {
  search?: string;
  teamId?: string;
  active?: boolean;
  role?: string;
  invitation?: InvitationFilter;
}

export const employeeKeys = {
  all: ['employees'] as const,
  list: (query: EmployeeListQuery) => ['employees', 'list', query] as const,
  count: (active: boolean | undefined) => ['employees', 'count', active ?? 'all'] as const,
  detail: (id: string) => ['employees', 'detail', id] as const,
  activity: (id: string, page: number, size: number) => ['employees', 'activity', id, page, size] as const,
  documents: (id: string, page: number) => ['employees', 'documents', id, page] as const,
  corrections: (id: string, page: number) => ['employees', 'corrections', id, page] as const,
  pendingCorrections: (id: string) => ['employees', 'corrections', id, 'pending'] as const,
  leave: (id: string, page: number) => ['employees', 'leave', id, page] as const,
  pendingLeave: (id: string) => ['employees', 'leave', id, 'pending'] as const,
  balance: (id: string, year: number) => ['employees', 'balance', id, year] as const,
  roles: ['employees', 'roles'] as const,
  schedules: ['employees', 'schedules'] as const,
};

function listParams(query: EmployeeListQuery) {
  return {
    ...pageParams(query),
    ...(query.search ? { search: query.search } : {}),
    ...(query.teamId ? { teamId: query.teamId } : {}),
    ...(query.active !== undefined ? { active: query.active } : {}),
    ...(query.role ? { role: query.role } : {}),
    ...(query.invitation ? { invitation: query.invitation } : {}),
  };
}

export function useEmployees(query: EmployeeListQuery, enabled = true) {
  return useQuery({
    queryKey: employeeKeys.list(query),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/api/v1/employees', { params: { query: listParams(query) }, signal })),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Number of employees with the given status (the list's totalItems, one row fetched). */
export function useEmployeeCount(active: boolean | undefined, enabled = true) {
  return useQuery({
    queryKey: employeeKeys.count(active),
    queryFn: async ({ signal }) => {
      const page = await unwrap(
        api.GET('/api/v1/employees', {
          params: { query: { page: 0, size: 1, ...(active !== undefined ? { active } : {}) } },
          signal,
        }),
      );
      return page.totalItems;
    },
    enabled,
  });
}

/** How often an employee is read again while their welcome email is still on its way (deliveryStatus PENDING). */
export const DELIVERY_POLL_MS = 3000;

/**
 * One employee. While the welcome email is still being sent the record is read again every few seconds, so
 * "Sending…" turns into sent or "couldn't send" without a reload; the backend settles it within minutes.
 */
export function useEmployee(employeeId: string) {
  return useQuery({
    queryKey: employeeKeys.detail(employeeId),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/api/v1/employees/{employeeId}', { params: { path: { employeeId } }, signal })),
    refetchInterval: (query) =>
      query.state.data?.account?.invitation?.deliveryStatus === 'PENDING' ? DELIVERY_POLL_MS : false,
  });
}

/** Roles to grant (needs roles.manage or employees.manage). */
export function useRoles(enabled = true) {
  return useQuery({
    queryKey: employeeKeys.roles,
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/roles', { signal })),
    staleTime: 5 * 60_000,
    enabled,
  });
}

/** Work schedules to choose from (needs schedules.manage or employees.manage). */
export function useWorkSchedules(enabled = true) {
  return useQuery({
    queryKey: employeeKeys.schedules,
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/work-schedules', { signal })),
    staleTime: 5 * 60_000,
    enabled,
  });
}

function useInvalidateEmployees() {
  const queryClient = useQueryClient();
  return (employee?: Employee) => {
    if (employee) queryClient.setQueryData(employeeKeys.detail(employee.id), employee);
    return queryClient.invalidateQueries({ queryKey: employeeKeys.all });
  };
}

/**
 * Mutations whose answer holds a password or an activation link shown once keep nothing in the mutation cache:
 * the caller takes the secret into its own state and resets the mutation, which then drops it at once.
 */
const SECRET_ANSWER = { gcTime: 0 } as const;

export function useCreateEmployee() {
  const invalidate = useInvalidateEmployees();
  return useMutation({
    ...SECRET_ANSWER,
    mutationFn: (body: CreateEmployee) => unwrap(api.POST('/api/v1/employees', { body })),
    onSuccess: (created) => invalidate(created.employee),
  });
}

export function useUpdateEmployee(employeeId: string) {
  const invalidate = useInvalidateEmployees();
  return useMutation({
    mutationFn: (body: UpdateEmployee) =>
      unwrap(api.PUT('/api/v1/employees/{employeeId}', { params: { path: { employeeId } }, body })),
    onSuccess: (employee) => invalidate(employee),
  });
}

export function useAssignRoles(employeeId: string) {
  const invalidate = useInvalidateEmployees();
  return useMutation({
    mutationFn: (body: { roles: string[]; version: number }) =>
      unwrap(api.PUT('/api/v1/employees/{employeeId}/roles', { params: { path: { employeeId } }, body })),
    onSuccess: (employee) => invalidate(employee),
  });
}

export function useDeactivateEmployee() {
  const invalidate = useInvalidateEmployees();
  return useMutation({
    mutationFn: (employeeId: string) =>
      unwrap(api.POST('/api/v1/employees/{employeeId}/deactivate', { params: { path: { employeeId } } })),
    onSuccess: (employee) => invalidate(employee),
  });
}

export function useActivateEmployee() {
  const invalidate = useInvalidateEmployees();
  return useMutation({
    mutationFn: (employeeId: string) =>
      unwrap(api.POST('/api/v1/employees/{employeeId}/activate', { params: { path: { employeeId } } })),
    onSuccess: (employee) => invalidate(employee),
  });
}

export type InvitationDelivery = NonNullable<SendInvitation['delivery']>;

/**
 * A new activation link: EMAIL sends the welcome email; LINK sends nothing and answers with the link once
 * (`activationUrl`), for the administrator to pass on.
 */
export function useSendInvitation() {
  const invalidate = useInvalidateEmployees();
  return useMutation({
    ...SECRET_ANSWER,
    mutationFn: ({ employeeId, delivery }: { employeeId: string; delivery: InvitationDelivery }) =>
      unwrap(
        api.POST('/api/v1/employees/{employeeId}/invitation', {
          params: { path: { employeeId } },
          body: { delivery },
        }),
      ),
    onSuccess: () => invalidate(),
  });
}

export function useRevokeInvitation() {
  const invalidate = useInvalidateEmployees();
  return useMutation({
    mutationFn: (employeeId: string) =>
      unwrap(api.DELETE('/api/v1/employees/{employeeId}/invitation', { params: { path: { employeeId } } })),
    onSuccess: () => invalidate(),
  });
}

/**
 * A new temporary password: generated (returned once as `oneTimePassword`) or the administrator's own
 * (`temporaryPassword`, never returned). The caller shows a generated one once and keeps it nowhere.
 */
export function useResetPassword() {
  const invalidate = useInvalidateEmployees();
  return useMutation({
    ...SECRET_ANSWER,
    mutationFn: ({ employeeId, temporaryPassword }: { employeeId: string; temporaryPassword?: string }) =>
      unwrap(
        api.POST('/api/v1/employees/{employeeId}/reset-password', {
          params: { path: { employeeId } },
          body: temporaryPassword === undefined ? {} : { temporaryPassword },
        }),
      ),
    onSuccess: () => invalidate(),
  });
}

export function useResetTwoStep() {
  const invalidate = useInvalidateEmployees();
  return useMutation({
    mutationFn: (employeeId: string) =>
      unwrap(api.POST('/api/v1/employees/{employeeId}/mfa/reset', { params: { path: { employeeId } } })),
    onSuccess: () => invalidate(),
  });
}

export function useEmployeeActivity(employeeId: string, page: number, size: number) {
  return useQuery({
    queryKey: employeeKeys.activity(employeeId, page, size),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employees/{employeeId}/activity', {
          params: { path: { employeeId }, query: { page, size } },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

export function useEmployeeDocuments(employeeId: string, page: number) {
  return useQuery({
    queryKey: employeeKeys.documents(employeeId, page),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employees/{employeeId}/documents', {
          params: { path: { employeeId }, query: { page, size: 20 } },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

export function useUploadEmployeeDocument(employeeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ file, category }: { file: File; category: DocumentCategory }) =>
      unwrap(
        api.POST('/api/v1/employees/{employeeId}/documents', {
          params: { path: { employeeId }, query: { category } },
          // The contract types the binary part as a string; the browser sends the File as multipart.
          body: { file: file as unknown as string },
          bodySerializer: () => {
            const form = new FormData();
            form.append('file', file);
            return form;
          },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['employees', 'documents', employeeId] }),
  });
}

/** The document's content through the dashboard server, which adds the session; never cached by the browser. */
export function documentContentUrl(documentId: string): string {
  return `/api/backend/api/v1/documents/${encodeURIComponent(documentId)}/content`;
}

export function useEmployeeCorrections(employeeId: string, page: number, enabled = true) {
  return useQuery({
    queryKey: employeeKeys.corrections(employeeId, page),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/time-corrections', {
          params: { query: { employeeId, page, size: 20 } },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function usePendingCorrections(employeeId: string, enabled = true) {
  return useQuery({
    queryKey: employeeKeys.pendingCorrections(employeeId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/time-corrections', {
          params: { query: { employeeId, status: 'PENDING', page: 0, size: 10 } },
          signal,
        }),
      ),
    enabled,
  });
}

export function useEmployeeLeaveRequests(employeeId: string, page: number, enabled = true) {
  return useQuery({
    queryKey: employeeKeys.leave(employeeId, page),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/leave-requests', {
          params: { query: { employeeId, page, size: 20 } },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function usePendingLeaveRequests(employeeId: string, enabled = true) {
  return useQuery({
    queryKey: employeeKeys.pendingLeave(employeeId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/leave-requests', {
          params: { query: { employeeId, status: 'PENDING', page: 0, size: 10 } },
          signal,
        }),
      ),
    enabled,
  });
}

/** The year's leave balance; undefined (not an error) when the year has no balance yet. */
export function useLeaveBalance(employeeId: string, year: number, enabled = true) {
  return useQuery({
    queryKey: employeeKeys.balance(employeeId, year),
    queryFn: async ({ signal }) => {
      try {
        return await unwrap(
          api.GET('/api/v1/employees/{employeeId}/leave-balances/{year}', {
            params: { path: { employeeId, year } },
            signal,
          }),
        );
      } catch (error) {
        if (error instanceof ApiError && error.code === 'NOT_FOUND') return null;
        throw error;
      }
    },
    enabled,
  });
}
