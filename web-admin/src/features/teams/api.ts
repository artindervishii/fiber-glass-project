'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@/api/schema';
import { api, unwrap } from '@/lib/api/client';
import { employeeKeys } from '../employees/api';

export type TeamSummary = components['schemas']['TeamSummaryResponse'];
export type Team = components['schemas']['TeamResponse'];
export type CreateTeam = components['schemas']['CreateTeamRequest'];
export type UpdateTeam = components['schemas']['UpdateTeamRequest'];
export type EmployeeRef = components['schemas']['EmployeeRef'];

export interface TeamListQuery {
  active?: boolean;
  page: number;
  size: number;
}

export const teamKeys = {
  all: ['teams'] as const,
  list: (query: TeamListQuery) => ['teams', 'list', query] as const,
  options: ['teams', 'options'] as const,
  detail: (id: string) => ['teams', 'detail', id] as const,
};

export function useTeams(query: TeamListQuery, enabled = true) {
  return useQuery({
    queryKey: teamKeys.list(query),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/teams', {
          params: {
            query: {
              page: query.page,
              size: query.size,
              sort: ['name,asc'],
              ...(query.active !== undefined ? { active: query.active } : {}),
            },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Every active team the account may see, for filters and pickers (companies have a handful of crews). */
export function useTeamOptions(enabled = true) {
  return useQuery({
    queryKey: teamKeys.options,
    queryFn: async ({ signal }) => {
      const page = await unwrap(
        api.GET('/api/v1/teams', {
          params: { query: { active: true, page: 0, size: 100, sort: ['name,asc'] } },
          signal,
        }),
      );
      return page.items;
    },
    staleTime: 60_000,
    enabled,
  });
}

export function useTeam(teamId: string | undefined) {
  return useQuery({
    queryKey: teamKeys.detail(teamId ?? ''),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/api/v1/teams/{teamId}', { params: { path: { teamId: teamId ?? '' } }, signal })),
    enabled: Boolean(teamId),
  });
}

function useInvalidateTeams() {
  const queryClient = useQueryClient();
  return (team?: Team) => {
    if (team) queryClient.setQueryData(teamKeys.detail(team.id), team);
    // Membership shows on employee records too.
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: teamKeys.all }),
      queryClient.invalidateQueries({ queryKey: employeeKeys.all }),
    ]);
  };
}

export function useCreateTeam() {
  const invalidate = useInvalidateTeams();
  return useMutation({
    mutationFn: (body: CreateTeam) => unwrap(api.POST('/api/v1/teams', { body })),
    onSuccess: (team) => invalidate(team),
  });
}

export function useUpdateTeam(teamId: string) {
  const invalidate = useInvalidateTeams();
  return useMutation({
    mutationFn: (body: UpdateTeam) =>
      unwrap(api.PUT('/api/v1/teams/{teamId}', { params: { path: { teamId } }, body })),
    onSuccess: (team) => invalidate(team),
  });
}

export function useDeleteTeam() {
  const invalidate = useInvalidateTeams();
  return useMutation({
    mutationFn: (teamId: string) =>
      unwrap(api.DELETE('/api/v1/teams/{teamId}', { params: { path: { teamId } } })),
    onSuccess: () => invalidate(),
  });
}

/** Adds an employee to a team; they leave their previous team. */
export function addMember(teamId: string, employeeId: string) {
  return unwrap(
    api.PUT('/api/v1/teams/{teamId}/members/{employeeId}', { params: { path: { teamId, employeeId } } }),
  );
}

export function removeMember(teamId: string, employeeId: string) {
  return unwrap(
    api.DELETE('/api/v1/teams/{teamId}/members/{employeeId}', { params: { path: { teamId, employeeId } } }),
  );
}

export function addSupervisor(teamId: string, employeeId: string) {
  return unwrap(
    api.PUT('/api/v1/teams/{teamId}/supervisors/{employeeId}', { params: { path: { teamId, employeeId } } }),
  );
}

export function removeSupervisor(teamId: string, employeeId: string) {
  return unwrap(
    api.DELETE('/api/v1/teams/{teamId}/supervisors/{employeeId}', {
      params: { path: { teamId, employeeId } },
    }),
  );
}

export interface MembershipChanges {
  addMembers?: readonly string[];
  removeMembers?: readonly string[];
  addSupervisors?: readonly string[];
  removeSupervisors?: readonly string[];
}

export interface MembershipResult {
  done: number;
  failed: { employeeId: string; error: unknown }[];
  team?: Team;
}

/**
 * Applies membership changes one by one (the backend has one call per person) and reports what failed; the
 * changes that went through stay.
 */
export function useChangeMembership(teamId: string) {
  const invalidate = useInvalidateTeams();
  return useMutation({
    mutationFn: async (changes: MembershipChanges): Promise<MembershipResult> => {
      const steps: { employeeId: string; run: () => Promise<Team> }[] = [
        ...(changes.addMembers ?? []).map((id) => ({ employeeId: id, run: () => addMember(teamId, id) })),
        ...(changes.removeSupervisors ?? []).map((id) => ({
          employeeId: id,
          run: () => removeSupervisor(teamId, id),
        })),
        ...(changes.removeMembers ?? []).map((id) => ({
          employeeId: id,
          run: () => removeMember(teamId, id),
        })),
        ...(changes.addSupervisors ?? []).map((id) => ({
          employeeId: id,
          run: () => addSupervisor(teamId, id),
        })),
      ];
      const result: MembershipResult = { done: 0, failed: [] };
      for (const step of steps) {
        try {
          result.team = await step.run();
          result.done += 1;
        } catch (error) {
          result.failed.push({ employeeId: step.employeeId, error });
        }
      }
      return result;
    },
    onSettled: (result) => invalidate(result?.team),
  });
}

export type DashboardOverview = components['schemas']['DashboardOverviewResponse'];
export type MemberStatus = components['schemas']['TeamMemberStatusResponse'];

/** The dashboard counts for one team (live attendance, leave, overtime), as the backend computes them. */
export function teamOverviewQuery(teamId: string) {
  return {
    queryKey: ['dashboard', 'overview', { teamId }] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      unwrap(api.GET('/api/v1/dashboard/overview', { params: { query: { teamId } }, signal })),
    refetchInterval: 60_000,
  };
}

export function useTeamOverview(teamId: string, enabled = true) {
  return useQuery({ ...teamOverviewQuery(teamId), enabled });
}

/** Live attendance of a team's members (state, clock-in, today's minutes). */
export function useTeamStatus(teamId: string, enabled = true) {
  return useQuery({
    queryKey: ['attendance', 'status', { teamId }] as const,
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/attendance/status', {
          params: { query: { teamId, page: 0, size: 100 } },
          signal,
        }),
      ),
    refetchInterval: 60_000,
    enabled,
  });
}

/** Leave that touches the next days (from today to `to`), for a team or everyone in scope. */
export function useUpcomingLeave(from: string, to: string, teamId?: string, enabled = true) {
  return useQuery({
    queryKey: ['leave', 'upcoming', { from, to, teamId: teamId ?? null }] as const,
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/leave-requests', {
          params: {
            query: { from, to, page: 0, size: 20, sort: ['startDate,asc'], ...(teamId ? { teamId } : {}) },
          },
          signal,
        }),
      ),
    enabled,
  });
}
