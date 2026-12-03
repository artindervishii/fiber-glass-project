'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@/api/schema';
import { api, unwrap } from '@/lib/api/client';

export type CompanySettings = components['schemas']['CompanySettingsResponse'];
export type UpdateCompanySettings = components['schemas']['UpdateCompanySettingsRequest'];
export type AttendancePolicy = components['schemas']['AttendancePolicySettings'];
export type LeavePolicy = components['schemas']['LeavePolicySettings'];
export type SecurityPolicy = components['schemas']['SecurityPolicySettings'];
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
