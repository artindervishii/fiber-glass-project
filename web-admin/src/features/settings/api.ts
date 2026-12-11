'use client';

import { type QueryClient, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@/api/schema';
import { api, BFF_BASE_URL, unwrap } from '@/lib/api/client';

export type CompanySettings = components['schemas']['CompanySettingsResponse'];
export type UpdateCompanySettings = components['schemas']['UpdateCompanySettingsRequest'];
export type AttendancePolicy = components['schemas']['AttendancePolicySettings'];
export type LeavePolicy = components['schemas']['LeavePolicySettings'];
export type SecurityPolicy = components['schemas']['SecurityPolicySettings'];
export type WorkReminderSettings = components['schemas']['WorkReminderSettings'];
export type WorkSchedule = components['schemas']['WorkScheduleResponse'];
export type WorkScheduleDay = components['schemas']['WorkScheduleDay'];
export type DayOfWeek = WorkScheduleDay['dayOfWeek'];
export type PublicHoliday = components['schemas']['PublicHolidayResponse'];
export type Role = components['schemas']['RoleResponse'];
export type Permission = components['schemas']['PermissionResponse'];
export type MfaStatus = components['schemas']['MfaStatusResponse'];

export const WEEK_DAYS: readonly DayOfWeek[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

export const settingsKeys = {
  company: ['settings', 'company'] as const,
  schedules: ['settings', 'work-schedules'] as const,
  holidaysAll: ['settings', 'public-holidays'] as const,
  holidays: (region: string | undefined, year: number) =>
    ['settings', 'public-holidays', { region, year }] as const,
  roles: ['settings', 'roles'] as const,
  permissions: ['settings', 'permissions'] as const,
  mfa: ['settings', 'my-mfa'] as const,
  employee: (id: string) => ['settings', 'employee', id] as const,
  sessions: ['settings', 'my-sessions'] as const,
  roleUsers: (code: string, size: number) => ['settings', 'role-users', { code, size }] as const,
};

/* Company settings: one record with one version, edited a section at a time. */

export function useCompanySettings(enabled = true) {
  return useQuery({
    queryKey: settingsKeys.company,
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/company-settings', { signal })),
    enabled,
  });
}

/** The PUT body for the stored settings with one section's changes applied. */
export function settingsUpdate(
  current: CompanySettings,
  changes: Partial<Omit<UpdateCompanySettings, 'version'>>,
): UpdateCompanySettings {
  return {
    companyName: current.companyName,
    companyCity: current.companyCity,
    supportEmail: current.supportEmail,
    supportPhone: current.supportPhone,
    defaultTimeZone: current.defaultTimeZone,
    defaultHolidayRegion: current.defaultHolidayRegion,
    defaultLanguage: current.defaultLanguage,
    defaultWorkScheduleId: current.defaultWorkScheduleId,
    attendance: current.attendance,
    leave: current.leave,
    security: current.security,
    workReminders: current.workReminders,
    ...changes,
    version: current.version,
  };
}

export function useSaveCompanySettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateCompanySettings) => unwrap(api.PUT('/api/v1/company-settings', { body })),
    onSuccess: (saved) => queryClient.setQueryData(settingsKeys.company, saved),
  });
}

/* Company logo: uploaded and removed on its own, outside the settings' version. */

export type CompanyLogo = components['schemas']['CompanyLogoResponse'];

/** The logo image through the dashboard server; `updatedAt` makes a replaced logo load afresh. */
export function companyLogoUrl(logo: CompanyLogo): string {
  return `${BFF_BASE_URL}/api/v1/company-settings/logo?v=${encodeURIComponent(logo.updatedAt)}`;
}

function setLogo(queryClient: QueryClient, logo: CompanyLogo | undefined) {
  queryClient.setQueryData<CompanySettings>(settingsKeys.company, (current) => {
    if (!current) return current;
    const { logo: _previous, ...rest } = current;
    return logo ? { ...rest, logo } : rest;
  });
}

export function useUploadCompanyLogo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) =>
      unwrap(
        api.PUT('/api/v1/company-settings/logo', {
          // The contract types the binary part as a string; the browser sends the File as multipart.
          body: { file: file as unknown as string },
          bodySerializer: () => {
            const form = new FormData();
            form.append('file', file);
            return form;
          },
        }),
      ),
    onSuccess: (logo) => setLogo(queryClient, logo),
  });
}

export function useRemoveCompanyLogo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.DELETE('/api/v1/company-settings/logo')),
    onSuccess: () => setLogo(queryClient, undefined),
  });
}

/* My sign-in sessions (Security and account). */

export type SignInSession = components['schemas']['SignInSessionResponse'];

export function useMySessions() {
  return useQuery({
    queryKey: settingsKeys.sessions,
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/me/sessions', { signal })),
  });
}

export function useSignOutSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) =>
      unwrap(api.DELETE('/api/v1/me/sessions/{sessionId}', { params: { path: { sessionId } } })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: settingsKeys.sessions }),
  });
}

export function useSignOutOtherSessions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/me/sessions/revoke-others')),
    onSettled: () => queryClient.invalidateQueries({ queryKey: settingsKeys.sessions }),
  });
}

/* Users per role (Roles and permissions): active employees whose account holds the role. */

const ROLE_USERS_SHOWN = 6;

function roleUsersQuery(code: string, size: number) {
  return {
    queryKey: settingsKeys.roleUsers(code, size),
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      unwrap(
        api.GET('/api/v1/employees', {
          params: { query: { role: code, active: true, page: 0, size, sort: ['lastName,asc'] } },
          signal,
        }),
      ),
  };
}

/** How many active users hold each role, by role code (absent while loading or when not allowed). */
export function useRoleUserCounts(codes: readonly string[], enabled: boolean): Record<string, number> {
  const results = useQueries({
    queries: codes.map((code) => ({ ...roleUsersQuery(code, 1), enabled })),
  });
  const counts: Record<string, number> = {};
  codes.forEach((code, index) => {
    const total = results[index]?.data?.totalItems;
    if (total !== undefined) counts[code] = total;
  });
  return counts;
}

/** The first active users with a role, by last name, and how many there are in all. */
export function useRoleUsers(code: string | undefined, enabled: boolean) {
  return useQuery({
    ...roleUsersQuery(code ?? '', ROLE_USERS_SHOWN),
    enabled: enabled && Boolean(code),
  });
}

/* Work schedules */

export function useWorkSchedules(enabled = true) {
  return useQuery({
    queryKey: settingsKeys.schedules,
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/work-schedules', { signal })),
    enabled,
  });
}

export interface ScheduleInput {
  name: string;
  description?: string;
  active: boolean;
  days: WorkScheduleDay[];
}

export function useSaveWorkSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ schedule, input }: { schedule?: WorkSchedule; input: ScheduleInput }) =>
      schedule
        ? unwrap(
            api.PUT('/api/v1/work-schedules/{scheduleId}', {
              params: { path: { scheduleId: schedule.id } },
              body: { ...input, version: schedule.version },
            }),
          )
        : unwrap(
            api.POST('/api/v1/work-schedules', {
              body: { name: input.name, description: input.description, days: input.days },
            }),
          ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: settingsKeys.schedules }),
  });
}

/* Public holidays */

export function usePublicHolidays(region: string | undefined, year: number) {
  return useQuery({
    queryKey: settingsKeys.holidays(region, year),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/api/v1/public-holidays', { params: { query: { region, year } }, signal })),
  });
}

export interface HolidayInput {
  date: string;
  name: string;
}

export function useSaveHoliday() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      holiday,
      region,
      input,
    }: {
      holiday?: PublicHoliday;
      region: string;
      input: HolidayInput;
    }) =>
      holiday
        ? unwrap(
            api.PUT('/api/v1/public-holidays/{holidayId}', {
              params: { path: { holidayId: holiday.id } },
              body: { ...input, version: holiday.version },
            }),
          )
        : unwrap(api.POST('/api/v1/public-holidays', { body: { ...input, region } })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: settingsKeys.holidaysAll }),
  });
}

export function useDeleteHoliday() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (holiday: PublicHoliday) =>
      unwrap(
        api.DELETE('/api/v1/public-holidays/{holidayId}', { params: { path: { holidayId: holiday.id } } }),
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: settingsKeys.holidaysAll }),
  });
}

/* Roles and permissions */

export function useRoles() {
  return useQuery({
    queryKey: settingsKeys.roles,
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/roles', { signal })),
  });
}

export function usePermissions() {
  return useQuery({
    queryKey: settingsKeys.permissions,
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/permissions', { signal })),
    staleTime: Infinity,
  });
}

export interface NewRoleInput {
  code: string;
  name: string;
  description?: string;
  permissions: string[];
}

export function useCreateRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: NewRoleInput) => unwrap(api.POST('/api/v1/roles', { body })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: settingsKeys.roles }),
  });
}

export function useUpdateRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ role, permissions }: { role: Role; permissions: string[] }) =>
      unwrap(
        api.PUT('/api/v1/roles/{roleId}', {
          params: { path: { roleId: role.id } },
          body: { name: role.name, description: role.description, permissions, version: role.version },
        }),
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: settingsKeys.roles }),
  });
}

export function useDeleteRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (role: Role) =>
      unwrap(api.DELETE('/api/v1/roles/{roleId}', { params: { path: { roleId: role.id } } })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: settingsKeys.roles }),
  });
}

/* Two-step sign-in */

export function useMyMfaStatus() {
  return useQuery({
    queryKey: settingsKeys.mfa,
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/auth/mfa', { signal })),
  });
}

export function useDisableMyMfa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => unwrap(api.POST('/api/v1/auth/mfa/disable', { body: { code } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: settingsKeys.mfa }),
  });
}

export function useNewRecoveryCodes() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => unwrap(api.POST('/api/v1/auth/mfa/recovery-codes', { body: { code } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: settingsKeys.mfa }),
  });
}

export function useEmployeeAccount(employeeId: string | undefined) {
  return useQuery({
    queryKey: settingsKeys.employee(employeeId ?? ''),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employees/{employeeId}', {
          params: { path: { employeeId: employeeId ?? '' } },
          signal,
        }),
      ),
    enabled: employeeId !== undefined,
  });
}

export function useResetEmployeeMfa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (employeeId: string) =>
      unwrap(api.POST('/api/v1/employees/{employeeId}/mfa/reset', { params: { path: { employeeId } } })),
    onSettled: (_, __, employeeId) =>
      queryClient.invalidateQueries({ queryKey: settingsKeys.employee(employeeId) }),
  });
}
