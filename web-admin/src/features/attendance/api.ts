'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@/api/schema';
import { api, unwrap } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import { hoursKeys } from '../working-hours/api';

export type AttendanceEvent = components['schemas']['AttendanceEventResponse'];
export type AttendanceEventStatus = AttendanceEvent['status'];
export type MemberStatus = components['schemas']['TeamMemberStatusResponse'];
export type AttendanceMap = components['schemas']['AttendanceMapResponse'];
export type MapEntry = components['schemas']['AttendanceMapEntry'];
export type MapPointData = components['schemas']['AttendanceMapPoint'];
export type MapJobSite = components['schemas']['AttendanceMapJobSite'];
export type EventLocation = components['schemas']['LocationResponse'];
export type ResolveRequest = components['schemas']['ResolveAttendanceEventRequest'];
export type EmployeeRef = components['schemas']['EmployeeRef'];
export type IdName = components['schemas']['IdName'];

/** The device id the backend gives the stop it adds when a session runs past midnight unconfirmed. */
export const SYSTEM_DEVICE = 'system';

export function isSystemStop(event: Pick<AttendanceEvent, 'deviceId' | 'type'>): boolean {
  return event.deviceId === SYSTEM_DEVICE && event.type === 'WORK_STOP';
}

export const attendanceKeys = {
  all: ['attendance'] as const,
  status: (teamId: string | undefined, page: number, size: number) =>
    ['attendance', 'status', { teamId, page, size }] as const,
  map: (date: string, teamId: string | undefined, jobSiteId: string | undefined) =>
    ['attendance', 'map', { date, teamId, jobSiteId }] as const,
  events: (query: EventQuery) => ['attendance', 'events', query] as const,
  event: (eventId: string) => ['attendance', 'event', eventId] as const,
};

/** Live state of every employee the account may see (today only: the backend has no date for it). */
export function useAttendanceStatus(teamId: string | undefined, page: number, size: number, enabled = true) {
  return useQuery({
    queryKey: attendanceKeys.status(teamId, page, size),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/attendance/status', {
          params: {
            query: { page, size, sort: ['displayName,asc'], ...(teamId ? { teamId } : {}) },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
    enabled,
  });
}

/** The sessions of a day with their recorded start and stop points, and the job sites, for the table and map. */
export function useAttendanceMap(
  date: string,
  teamId: string | undefined,
  jobSiteId?: string,
  enabled = true,
  live = false,
) {
  return useQuery({
    queryKey: attendanceKeys.map(date, teamId, jobSiteId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/attendance/map', {
          params: {
            query: { date, ...(teamId ? { teamId } : {}), ...(jobSiteId ? { jobSiteId } : {}) },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    refetchInterval: live ? 60_000 : false,
    enabled,
  });
}

export interface EventQuery {
  status?: AttendanceEventStatus;
  employeeId?: string;
  page: number;
  size: number;
}

/** Stored attendance events, newest first (viewing other people's events is audited by the backend). */
export function useAttendanceEvents(query: EventQuery, enabled = true) {
  return useQuery({
    queryKey: attendanceKeys.events(query),
    queryFn: ({ signal }) => listEvents(query, signal),
    placeholderData: keepPreviousData,
    enabled,
  });
}

function listEvents(query: EventQuery, signal?: AbortSignal) {
  return unwrap(
    api.GET('/api/v1/attendance/events', {
      params: {
        query: {
          page: query.page,
          size: query.size,
          sort: ['occurredAt,desc'],
          ...(query.status ? { status: query.status } : {}),
          ...(query.employeeId ? { employeeId: query.employeeId } : {}),
        },
      },
      signal,
    }),
  );
}

/**
 * One event for `/attendance?event={id}` (links from notifications and the audit log). Resolves to `null` when
 * the backend answers NOT_FOUND: the event doesn't exist or is outside the account's teams.
 */
export function useAttendanceEvent(eventId: string | undefined) {
  return useQuery({
    queryKey: attendanceKeys.event(eventId ?? ''),
    queryFn: async ({ signal }) => {
      try {
        return await unwrap(
          api.GET('/api/v1/attendance/events/{eventId}', {
            params: { path: { eventId: eventId ?? '' } },
            signal,
          }),
        );
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    enabled: Boolean(eventId),
    staleTime: 60_000,
  });
}

/** Accept (optionally at a corrected time) or reject an event that needs review; the backend recomputes the day. */
export function useResolveEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId, body }: { eventId: string; body: ResolveRequest }) =>
      unwrap(
        api.POST('/api/v1/attendance/events/{eventId}/resolve', { params: { path: { eventId } }, body }),
      ),
    onSuccess: (event) => {
      queryClient.setQueryData(attendanceKeys.event(event.id), event);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: attendanceKeys.all }),
        queryClient.invalidateQueries({ queryKey: hoursKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ]),
  });
}
