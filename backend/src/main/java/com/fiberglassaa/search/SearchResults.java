package com.fiberglassaa.search;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.corrections.CorrectionSearch;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeSearch;
import com.fiberglassaa.leave.LeaveSearch;
import com.fiberglassaa.organization.OrganizationSearch;
import com.fiberglassaa.organization.OrganizationSearch.JobSiteHit;
import com.fiberglassaa.organization.OrganizationSearch.ProjectHit;
import com.fiberglassaa.organization.OrganizationSearch.TeamHit;
import com.fiberglassaa.organization.TeamDirectory;
import com.fiberglassaa.search.api.SearchResult;
import com.fiberglassaa.search.api.SearchResultType;
import java.util.Collection;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

/**
 * Turns the modules' search hits into {@link SearchResult}s and resolves stored results again, each through its
 * module's read rule. Time corrections have no number: they are found through the employees whose name or number
 * matched.
 */
@Component
class SearchResults {

    private static final String INACTIVE = "INACTIVE";
    private static final String SEPARATOR = " · ";

    private final EmployeeSearch employeeSearch;
    private final OrganizationSearch organizationSearch;
    private final LeaveSearch leaveSearch;
    private final CorrectionSearch correctionSearch;
    private final EmployeeDirectory employees;
    private final TeamDirectory teams;

    SearchResults(EmployeeSearch employeeSearch, OrganizationSearch organizationSearch, LeaveSearch leaveSearch,
                  CorrectionSearch correctionSearch, EmployeeDirectory employees, TeamDirectory teams) {
        this.employeeSearch = employeeSearch;
        this.organizationSearch = organizationSearch;
        this.leaveSearch = leaveSearch;
        this.correctionSearch = correctionSearch;
        this.employees = employees;
        this.teams = teams;
    }

    record Group(long total, List<SearchResult> items) {
    }

    /**
     * Hits of one type for a cleaned term (lower case, no wildcards). Inactive employees, teams and job sites and
     * archived projects (and their sites) only with {@code includeArchived}, after all active ones.
     */
    Group search(SearchResultType type, String term, int limit, boolean includeArchived) {
        return switch (type) {
            case EMPLOYEE -> {
                EmployeeSearch.Hits hits = employeeSearch.search(term, limit, includeArchived);
                yield new Group(hits.total(), employeeResults(hits.items()));
            }
            case TEAM -> {
                OrganizationSearch.Hits<TeamHit> hits = organizationSearch.teams(term, limit, includeArchived);
                yield new Group(hits.total(), hits.items().stream().map(SearchResults::team).toList());
            }
            case PROJECT -> {
                OrganizationSearch.Hits<ProjectHit> hits = organizationSearch.projects(term, limit, includeArchived);
                yield new Group(hits.total(), hits.items().stream().map(SearchResults::project).toList());
            }
            case JOB_SITE -> {
                OrganizationSearch.Hits<JobSiteHit> hits = organizationSearch.jobSites(term, limit, includeArchived);
                yield new Group(hits.total(), hits.items().stream().map(SearchResults::jobSite).toList());
            }
            case LEAVE_REQUEST -> {
                List<UUID> matchingEmployees = employeeSearch.idsMatching(term, SearchService.MAX_MATCHING_EMPLOYEES);
                LeaveSearch.Hits hits = leaveSearch.search(term, matchingEmployees, limit);
                yield new Group(hits.total(), leaveResults(hits.items()));
            }
            case TIME_CORRECTION -> {
                List<UUID> matchingEmployees = employeeSearch.idsMatching(term, SearchService.MAX_MATCHING_EMPLOYEES);
                CorrectionSearch.Hits hits = correctionSearch.search(matchingEmployees, limit);
                yield new Group(hits.total(), correctionResults(hits.items()));
            }
        };
    }

    /** Current results for stored references, only those the caller may still see. Keyed by type, then ID. */
    Map<SearchResultType, Map<UUID, SearchResult>> resolve(Map<SearchResultType, Set<UUID>> wanted) {
        Map<SearchResultType, Map<UUID, SearchResult>> resolved = new EnumMap<>(SearchResultType.class);
        wanted.forEach((type, ids) -> {
            List<SearchResult> results = switch (type) {
                case EMPLOYEE -> employeeResults(employeeSearch.visible(ids));
                case TEAM -> organizationSearch.visibleTeams(ids).stream().map(SearchResults::team).toList();
                case PROJECT -> organizationSearch.visibleProjects(ids).stream().map(SearchResults::project).toList();
                case JOB_SITE -> organizationSearch.visibleJobSites(ids).stream().map(SearchResults::jobSite).toList();
                case LEAVE_REQUEST -> leaveResults(leaveSearch.visible(ids));
                case TIME_CORRECTION -> correctionResults(correctionSearch.visible(ids));
            };
            Map<UUID, SearchResult> byId = new HashMap<>();
            results.forEach(result -> byId.put(result.id(), result));
            resolved.put(type, byId);
        });
        return resolved;
    }

    private List<SearchResult> employeeResults(List<EmployeeSearch.Hit> hits) {
        Map<UUID, IdName> teamOf = hits.isEmpty() ? Map.of()
                : teams.teamsOf(hits.stream().map(EmployeeSearch.Hit::id).toList());
        return hits.stream().map(hit -> {
            IdName team = teamOf.get(hit.id());
            return new SearchResult(SearchResultType.EMPLOYEE, hit.id(), hit.displayName(),
                    join(hit.employeeNumber(), hit.jobTitle(), team == null ? null : team.name()),
                    hit.active() ? null : INACTIVE, null, null);
        }).toList();
    }

    private List<SearchResult> leaveResults(List<LeaveSearch.Hit> hits) {
        Map<UUID, EmployeeRef> refs = refs(hits.stream().map(LeaveSearch.Hit::employeeId).collect(Collectors.toSet()));
        return hits.stream().map(hit -> {
            EmployeeRef employee = Objects.requireNonNull(refs.get(hit.employeeId()), "employee of leave request");
            return new SearchResult(SearchResultType.LEAVE_REQUEST, hit.id(), hit.requestNumber(),
                    employee.displayName(), hit.status().name(), employee, hit.startDate());
        }).toList();
    }

    /** Title: the reason code (the dashboard words it); subtitle: the employee; date: the work day. */
    private List<SearchResult> correctionResults(List<CorrectionSearch.Hit> hits) {
        Map<UUID, EmployeeRef> refs = refs(hits.stream().map(CorrectionSearch.Hit::employeeId)
                .collect(Collectors.toSet()));
        return hits.stream().map(hit -> {
            EmployeeRef employee = Objects.requireNonNull(refs.get(hit.employeeId()), "employee of correction");
            return new SearchResult(SearchResultType.TIME_CORRECTION, hit.id(), hit.reason().name(),
                    employee.displayName(), hit.status().name(), employee, hit.date());
        }).toList();
    }

    private Map<UUID, EmployeeRef> refs(Collection<UUID> employeeIds) {
        return employeeIds.isEmpty() ? Map.of() : employees.refs(employeeIds);
    }

    private static SearchResult team(TeamHit hit) {
        return new SearchResult(SearchResultType.TEAM, hit.id(), hit.name(), null, hit.active() ? null : INACTIVE,
                null, null);
    }

    private static SearchResult project(ProjectHit hit) {
        return new SearchResult(SearchResultType.PROJECT, hit.id(), hit.name(), hit.code(), hit.status().name(), null,
                null);
    }

    private static SearchResult jobSite(JobSiteHit hit) {
        return new SearchResult(SearchResultType.JOB_SITE, hit.id(), hit.name(), join(hit.projectName(), hit.city()),
                hit.active() ? null : INACTIVE, null, null);
    }

    private static @Nullable String join(@Nullable String... parts) {
        String joined = Stream.of(parts).filter(part -> part != null && !part.isBlank())
                .collect(Collectors.joining(SEPARATOR));
        return joined.isEmpty() ? null : joined;
    }
}
