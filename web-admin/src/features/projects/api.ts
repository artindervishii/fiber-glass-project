import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@/api/schema';
import { api, unwrap } from '@/lib/api/client';

export type Project = components['schemas']['ProjectResponse'];
export type ProjectStatus = Project['status'];
export type JobSite = components['schemas']['JobSiteResponse'];
export type TeamAssignment = components['schemas']['ProjectTeamAssignmentResponse'];
export type EmployeeAssignment = components['schemas']['AssignmentResponse'];
export type ProjectAuditEvent = components['schemas']['AuditEventResponse'];
export type CreateProjectInput = components['schemas']['CreateProjectRequest'];
export type UpdateProjectInput = components['schemas']['UpdateProjectRequest'];
export type CreateJobSiteInput = components['schemas']['CreateJobSiteRequest'];
export type UpdateJobSiteInput = components['schemas']['UpdateJobSiteRequest'];
export type AssignTeamInput = components['schemas']['CreateProjectTeamAssignmentRequest'];
export type ProjectSort = 'name' | 'code' | 'startsOn';

export const PROJECT_STATUSES = ['ACTIVE', 'PLANNED', 'COMPLETED', 'ARCHIVED'] as const;

/** Job sites, team assignments and history entries one project page shows at most (one request each). */
export const SITES_SIZE = 200;
export const HISTORY_SIZE = 8;
export const EMPLOYEES_SIZE = 10;

export interface ProjectQuery {
  status?: ProjectStatus;
  search?: string;
  page: number;
  size: number;
  sort: { field: ProjectSort; direction: 'asc' | 'desc' };
}

export const projectKeys = {
  all: ['projects'] as const,
  list: (query: ProjectQuery) => ['projects', 'list', query] as const,
  count: (status: ProjectStatus | undefined, search: string | undefined) =>
    ['projects', 'count', status ?? 'ALL', search ?? ''] as const,
  one: (id: string) => ['projects', 'one', id] as const,
  sites: (projectId: string) => ['projects', 'sites', projectId] as const,
  site: (jobSiteId: string) => ['projects', 'site', jobSiteId] as const,
  teams: (projectId: string) => ['projects', 'teams', projectId] as const,
  employees: (projectId: string, activeOn: string, page: number) =>
    ['projects', 'employees', projectId, activeOn, page] as const,
  history: (projectId: string) => ['projects', 'history', projectId] as const,
};

export function useProjects(query: ProjectQuery) {
  return useQuery({
    queryKey: projectKeys.list(query),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/projects', {
          params: {
            query: {
              status: query.status,
              search: query.search || undefined,
              page: query.page,
              size: query.size,
              sort: [`${query.sort.field},${query.sort.direction}`],
            },
          },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

/** How many projects have a status (the tab counters): the list's totalItems for one row. */
export function useProjectCount(status: ProjectStatus | undefined, search: string | undefined) {
  return useQuery({
    queryKey: projectKeys.count(status, search),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/projects', {
          params: { query: { status, search: search || undefined, page: 0, size: 1 } },
          signal,
        }),
      ).then((page) => page.totalItems),
  });
}

export function useProject(id: string) {
  return useQuery({
    queryKey: projectKeys.one(id),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/api/v1/projects/{projectId}', { params: { path: { projectId: id } }, signal })),
  });
}

export function useJobSites(projectId: string) {
  return useQuery({
    queryKey: projectKeys.sites(projectId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/job-sites', {
          params: { query: { projectId, page: 0, size: SITES_SIZE, sort: ['name,asc'] } },
          signal,
        }),
      ),
  });
}

export function useJobSite(jobSiteId: string) {
  return useQuery({
    queryKey: projectKeys.site(jobSiteId),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/api/v1/job-sites/{jobSiteId}', { params: { path: { jobSiteId } }, signal })),
  });
}

export function useProjectTeams(projectId: string) {
  return useQuery({
    queryKey: projectKeys.teams(projectId),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/api/v1/projects/{projectId}/teams', { params: { path: { projectId } }, signal })),
  });
}

/** Employees assigned to the project on a day (through a team or one by one), the backend's list. */
export function useProjectEmployees(projectId: string, activeOn: string, page: number) {
  return useQuery({
    queryKey: projectKeys.employees(projectId, activeOn, page),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/employee-assignments', {
          params: { query: { projectId, activeOn, page, size: EMPLOYEES_SIZE, sort: ['validFrom,desc'] } },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

/** The project's own audit entries (created, changed, archived), newest first; needs audit.read. */
export function useProjectHistory(projectId: string, enabled: boolean) {
  return useQuery({
    queryKey: projectKeys.history(projectId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/audit-events', {
          params: { query: { entityType: 'PROJECT', entityId: projectId, page: 0, size: HISTORY_SIZE } },
          signal,
        }),
      ),
    enabled,
  });
}

/** What the new-project page sends: the project, then its job sites, then the teams for all of its sites. */
export interface NewProjectInput {
  project: CreateProjectInput;
  jobSites: Omit<CreateJobSiteInput, 'projectId'>[];
  teams: Omit<AssignTeamInput, 'jobSiteId'>[];
}

/** What was created; `failed` lists the job sites and teams the backend refused after the project was made. */
export interface NewProjectResult {
  project: Project;
  jobSites: JobSite[];
  teams: TeamAssignment[];
  failed: { kind: 'jobSite' | 'team'; label: string; error: unknown }[];
}

/**
 * Creates a project with its first job sites and teams: one request per item, in order. When the project
 * itself fails nothing was created and the error is thrown; later failures are reported in the result, so the
 * page can say what is missing and the project page can add it.
 */
export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      input,
      teamNames,
    }: {
      input: NewProjectInput;
      teamNames: Record<string, string>;
    }): Promise<NewProjectResult> => {
      const project = await unwrap(api.POST('/api/v1/projects', { body: input.project }));
      const result: NewProjectResult = { project, jobSites: [], teams: [], failed: [] };
      for (const site of input.jobSites) {
        try {
          result.jobSites.push(
            await unwrap(api.POST('/api/v1/job-sites', { body: { ...site, projectId: project.id } })),
          );
        } catch (error) {
          result.failed.push({ kind: 'jobSite', label: site.name, error });
        }
      }
      for (const team of input.teams) {
        try {
          result.teams.push(
            await unwrap(
              api.POST('/api/v1/projects/{projectId}/teams', {
                params: { path: { projectId: project.id } },
                body: team,
              }),
            ),
          );
        } catch (error) {
          result.failed.push({ kind: 'team', label: teamNames[team.teamId] ?? team.teamId, error });
        }
      }
      return result;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: projectKeys.all }),
  });
}

export function useUpdateProject(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateProjectInput) =>
      unwrap(api.PUT('/api/v1/projects/{projectId}', { params: { path: { projectId: id } }, body })),
    onSuccess: (project) => queryClient.setQueryData(projectKeys.one(id), project),
    onSettled: () => queryClient.invalidateQueries({ queryKey: projectKeys.all }),
  });
}

/** Adds a job site to a project, or changes one (with its version). */
export function useSaveJobSite(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      change:
        | { kind: 'create'; body: Omit<CreateJobSiteInput, 'projectId'> }
        | { kind: 'update'; jobSiteId: string; body: UpdateJobSiteInput },
    ) =>
      change.kind === 'create'
        ? unwrap(api.POST('/api/v1/job-sites', { body: { ...change.body, projectId } }))
        : unwrap(
            api.PUT('/api/v1/job-sites/{jobSiteId}', {
              params: { path: { jobSiteId: change.jobSiteId } },
              body: change.body,
            }),
          ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: projectKeys.all }),
  });
}

export function useAssignTeam(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AssignTeamInput) =>
      unwrap(api.POST('/api/v1/projects/{projectId}/teams', { params: { path: { projectId } }, body })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: projectKeys.all }),
  });
}

export function useRemoveTeam(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (teamAssignmentId: string) =>
      unwrap(
        api.DELETE('/api/v1/projects/{projectId}/teams/{teamAssignmentId}', {
          params: { path: { projectId, teamAssignmentId } },
        }),
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: projectKeys.all }),
  });
}

/** The fields of a project a status change sends back unchanged. */
export function updateOf(project: Project, change: Partial<UpdateProjectInput>): UpdateProjectInput {
  return {
    name: project.name,
    clientName: project.clientName,
    description: project.description,
    startsOn: project.startsOn,
    endsOn: project.endsOn,
    status: project.status,
    version: project.version,
    ...change,
  };
}

/** The fields of a job site an activation change sends back unchanged. */
export function siteUpdateOf(site: JobSite, change: Partial<UpdateJobSiteInput>): UpdateJobSiteInput {
  return {
    name: site.name,
    description: site.description,
    addressLine: site.addressLine,
    postalCode: site.postalCode,
    city: site.city,
    countryCode: site.countryCode,
    latitude: site.latitude,
    longitude: site.longitude,
    active: site.active,
    version: site.version,
    ...change,
  };
}
