package com.fiberglassaa.organization;

import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.organization.api.ProjectStatus;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Teams, projects and job sites for the global search, each with its list's read rule: all teams for team managers
 * and readers of all employees, otherwise the teams the caller supervises; projects and job sites for project
 * managers and anyone reading employees beyond themselves. Terms are lower case without SQL wildcards.
 */
@Service
public class OrganizationSearch {

    public record TeamHit(UUID id, String name, boolean active, int memberCount) {
    }

    public record ProjectHit(UUID id, String code, String name, ProjectStatus status) {
    }

    public record JobSiteHit(UUID id, String name, @Nullable String city, UUID projectId, String projectName,
                             boolean active) {
    }

    public record Hits<T>(long total, List<T> items) {

        static <T> Hits<T> none() {
            return new Hits<>(0, List.of());
        }
    }

    private static final UUID NO_ID = new UUID(0, 0);

    private final TeamRepository teams;
    private final ProjectRepository projects;
    private final JobSiteRepository jobSites;
    private final TeamDirectory directory;
    private final OrganizationAccess access;
    private final AccessScope accessScope;
    private final CurrentUserProvider currentUser;

    OrganizationSearch(TeamRepository teams, ProjectRepository projects, JobSiteRepository jobSites,
                       TeamDirectory directory, OrganizationAccess access, AccessScope accessScope,
                       CurrentUserProvider currentUser) {
        this.teams = teams;
        this.projects = projects;
        this.jobSites = jobSites;
        this.directory = directory;
        this.access = access;
        this.accessScope = accessScope;
        this.currentUser = currentUser;
    }

    @Transactional(readOnly = true)
    public Hits<TeamHit> teams(String term, int limit, boolean includeInactive) {
        boolean all = readsAllTeams();
        Set<UUID> visible = all ? Set.of(NO_ID) : supervisedTeamIds();
        if (visible.isEmpty()) {
            return Hits.none();
        }
        Page<Team> page = teams.rankedSearch(all, visible, term, includeInactive, PageRequest.of(0, limit));
        return new Hits<>(page.getTotalElements(), teamHits(page.getContent()));
    }

    @Transactional(readOnly = true)
    public List<TeamHit> visibleTeams(Collection<UUID> teamIds) {
        if (teamIds.isEmpty()) {
            return List.of();
        }
        boolean all = readsAllTeams();
        Set<UUID> supervised = all ? Set.of() : supervisedTeamIds();
        return teamHits(teams.findAllByIdIn(teamIds).stream()
                .filter(team -> all || supervised.contains(team.getId()))
                .toList());
    }

    @Transactional(readOnly = true)
    public Hits<ProjectHit> projects(String term, int limit, boolean includeArchived) {
        if (!access.mayRead()) {
            return Hits.none();
        }
        Page<Project> page = projects.rankedSearch(term, includeArchived, PageRequest.of(0, limit));
        return new Hits<>(page.getTotalElements(), page.map(OrganizationSearch::projectHit).getContent());
    }

    @Transactional(readOnly = true)
    public List<ProjectHit> visibleProjects(Collection<UUID> projectIds) {
        if (projectIds.isEmpty() || !access.mayRead()) {
            return List.of();
        }
        return projects.findAllByIdIn(projectIds).stream().map(OrganizationSearch::projectHit).toList();
    }

    @Transactional(readOnly = true)
    public Hits<JobSiteHit> jobSites(String term, int limit, boolean includeInactive) {
        if (!access.mayRead()) {
            return Hits.none();
        }
        Page<JobSite> page = jobSites.rankedSearch(term, includeInactive, PageRequest.of(0, limit));
        return new Hits<>(page.getTotalElements(), jobSiteHits(page.getContent()));
    }

    @Transactional(readOnly = true)
    public List<JobSiteHit> visibleJobSites(Collection<UUID> jobSiteIds) {
        if (jobSiteIds.isEmpty() || !access.mayRead()) {
            return List.of();
        }
        return jobSiteHits(jobSites.findAllByIdIn(jobSiteIds));
    }

    private List<TeamHit> teamHits(List<Team> found) {
        Map<UUID, Integer> counts = TeamRepositoryCounts.memberCounts(teams, found.stream().map(Team::getId).toList());
        return found.stream()
                .map(team -> new TeamHit(team.getId(), team.getName(), team.isActive(),
                        counts.getOrDefault(team.getId(), 0)))
                .toList();
    }

    private List<JobSiteHit> jobSiteHits(List<JobSite> found) {
        Set<UUID> projectIds = found.stream().map(JobSite::getProjectId).collect(Collectors.toSet());
        Map<UUID, Project> byId = projectIds.isEmpty() ? Map.of() : projects.findAllByIdIn(projectIds).stream()
                .collect(Collectors.toMap(Project::getId, Function.identity()));
        return found.stream()
                .filter(site -> byId.containsKey(site.getProjectId()))
                .map(site -> new JobSiteHit(site.getId(), site.getName(), site.getCity(), site.getProjectId(),
                        byId.get(site.getProjectId()).getName(), site.isActive()))
                .toList();
    }

    private static ProjectHit projectHit(Project project) {
        return new ProjectHit(project.getId(), project.getCode(), project.getName(), project.getStatus());
    }

    private boolean readsAllTeams() {
        return accessScope.has(GlobalPermission.TEAMS_MANAGE)
                || accessScope.scopeOf(ScopedPermission.EMPLOYEES_READ).orElse(Scope.SELF) == Scope.ALL;
    }

    private Set<UUID> supervisedTeamIds() {
        UUID self = currentUser.current().employeeId();
        if (self == null) {
            return Set.of();
        }
        Set<UUID> ids = new HashSet<>();
        directory.teamsSupervisedBy(self).forEach(team -> ids.add(team.id()));
        return ids;
    }
}
