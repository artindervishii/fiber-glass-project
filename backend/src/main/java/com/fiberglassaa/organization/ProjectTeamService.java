package com.fiberglassaa.organization;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.organization.api.CreateProjectTeamAssignmentRequest;
import com.fiberglassaa.organization.api.ProjectTeamAssignmentResponse;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Teams assigned to projects. Every member gets an employee assignment linked to the team assignment; members who
 * join the team later get one from the day they join, leavers' assignments end on the day they leave (or go, if
 * they had not started), and removing the team assignment removes the assignments it created.
 */
@Service
public class ProjectTeamService {

    private final ProjectTeamAssignmentRepository teamAssignments;
    private final EmployeeAssignmentRepository assignments;
    private final ProjectRepository projects;
    private final TeamRepository teams;
    private final JobSiteRepository jobSites;
    private final OrganizationAccess access;
    private final AccessScope accessScope;
    private final CompanySettingsService settings;
    private final AuditService audit;
    private final Clock clock;

    public ProjectTeamService(ProjectTeamAssignmentRepository teamAssignments, EmployeeAssignmentRepository assignments,
                              ProjectRepository projects, TeamRepository teams, JobSiteRepository jobSites,
                              OrganizationAccess access, AccessScope accessScope, CompanySettingsService settings,
                              AuditService audit, Clock clock) {
        this.teamAssignments = teamAssignments;
        this.assignments = assignments;
        this.projects = projects;
        this.teams = teams;
        this.jobSites = jobSites;
        this.access = access;
        this.accessScope = accessScope;
        this.settings = settings;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<ProjectTeamAssignmentResponse> list(UUID projectId) {
        access.requireRead();
        Project project = loadProject(projectId);
        List<ProjectTeamAssignment> found = teamAssignments.findByProject(projectId);
        Map<UUID, Team> teamsById = teams.findAllById(found.stream().map(ProjectTeamAssignment::getTeamId)
                .collect(Collectors.toSet())).stream().collect(Collectors.toMap(Team::getId, team -> team));
        Set<UUID> siteIds = found.stream().map(ProjectTeamAssignment::getJobSiteId)
                .filter(id -> id != null).collect(Collectors.toSet());
        Map<UUID, IdName> sites = new HashMap<>();
        if (!siteIds.isEmpty()) {
            jobSites.findAllByIdIn(siteIds).forEach(site -> sites.put(site.getId(), new IdName(site.getId(), site.getName())));
        }
        return found.stream().map(assignment -> toResponse(assignment, project, team(teamsById, assignment),
                assignment.getJobSiteId() == null ? null : sites.get(assignment.getJobSiteId()))).toList();
    }

    @Transactional
    public ProjectTeamAssignmentResponse assign(UUID projectId, CreateProjectTeamAssignmentRequest request) {
        accessScope.require(GlobalPermission.PROJECTS_MANAGE);
        Project project = loadProject(projectId);
        Team team = teams.findByIdForUpdate(request.teamId()).filter(Team::isActive)
                .orElseThrow(() -> ApiException.invalidField("teamId", FieldErrorCode.INVALID));
        IdName site = siteOfProject(request.jobSiteId(), projectId);
        LocalDate validTo = request.validTo();
        if (validTo != null && validTo.isBefore(request.validFrom())) {
            throw ApiException.invalidField("validTo", FieldErrorCode.NOT_ALLOWED);
        }
        if (teamAssignments.overlaps(projectId, team.getId(), request.validFrom(), validTo)) {
            throw ApiException.conflict("The team already has an overlapping assignment to the project.");
        }
        Instant now = clock.instant();
        ProjectTeamAssignment assignment = teamAssignments.save(new ProjectTeamAssignment(projectId, team.getId(),
                request.jobSiteId(), request.validFrom(), request.validTo(), now));
        for (UUID member : team.getMemberIds()) {
            createFor(member, assignment, assignment.getValidFrom(), now);
        }
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("projectId", projectId);
        details.put("teamId", team.getId());
        putIfPresent(details, "jobSiteId", request.jobSiteId());
        details.put("validFrom", request.validFrom());
        putIfPresent(details, "validTo", request.validTo());
        details.put("members", team.getMemberIds().size());
        audit.record("PROJECT_TEAM_ASSIGNED", "PROJECT_TEAM_ASSIGNMENT", assignment.getId(), null, details);
        return toResponse(assignment, project, team, site);
    }

    @Transactional
    public void remove(UUID projectId, UUID teamAssignmentId) {
        accessScope.require(GlobalPermission.PROJECTS_MANAGE);
        ProjectTeamAssignment assignment = teamAssignments.findByIdAndProjectId(teamAssignmentId, projectId)
                .orElseThrow(() -> ApiException.notFound("Team assignment not found."));
        List<UUID> members = assignments.findEmployeeIdsByTeamAssignment(teamAssignmentId);
        assignments.deleteByTeamAssignment(teamAssignmentId);
        teamAssignments.delete(assignment);
        for (UUID member : Set.copyOf(members)) {
            audit.record("ASSIGNMENT_DELETED", "EMPLOYEE_ASSIGNMENT", null, member,
                    Map.of("projectId", projectId, "teamAssignmentId", teamAssignmentId));
        }
        audit.record("PROJECT_TEAM_REMOVED", "PROJECT_TEAM_ASSIGNMENT", teamAssignmentId, null,
                Map.of("projectId", projectId, "teamId", assignment.getTeamId()));
    }

    /** A member joined the team: assigned from today to every project the team is assigned to and has not left. */
    @Transactional
    void memberJoined(UUID teamId, UUID employeeId) {
        LocalDate today = today();
        Instant now = clock.instant();
        for (ProjectTeamAssignment assignment : teamAssignments.findNotEndedOfTeam(teamId, today)) {
            if (!assignments.hasNotEndedFromTeam(assignment.getId(), employeeId, today)) {
                LocalDate from = assignment.getValidFrom().isAfter(today) ? assignment.getValidFrom() : today;
                createFor(employeeId, assignment, from, now);
            }
        }
    }

    /** A member left the team: the assignments it gave them end today, or go if they had not started yet. */
    @Transactional
    void memberLeft(UUID teamId, UUID employeeId) {
        LocalDate today = today();
        Instant now = clock.instant();
        for (EmployeeAssignment assignment : assignments.findNotEndedFromTeam(teamId, employeeId, today)) {
            Map<String, Object> details = Map.of("projectId", assignment.getProjectId(), "teamId", teamId);
            if (assignment.getValidFrom().isAfter(today)) {
                assignments.delete(assignment);
                audit.record("ASSIGNMENT_DELETED", "EMPLOYEE_ASSIGNMENT", assignment.getId(), employeeId, details);
            } else {
                assignment.endOn(today, now);
                audit.record("ASSIGNMENT_UPDATED", "EMPLOYEE_ASSIGNMENT", assignment.getId(), employeeId, details);
            }
        }
    }

    private void createFor(UUID employeeId, ProjectTeamAssignment team, LocalDate from, Instant now) {
        EmployeeAssignment created = assignments.save(new EmployeeAssignment(employeeId, team, from, now));
        audit.record("ASSIGNMENT_CREATED", "EMPLOYEE_ASSIGNMENT", created.getId(), employeeId,
                Map.of("projectId", team.getProjectId(), "validFrom", from, "teamAssignmentId", team.getId()));
    }

    private LocalDate today() {
        return LocalDate.now(clock.withZone(ZoneId.of(settings.profile().defaultTimeZone())));
    }

    private Project loadProject(UUID projectId) {
        return projects.findById(projectId).orElseThrow(() -> ApiException.notFound("Project not found."));
    }

    private @Nullable IdName siteOfProject(@Nullable UUID jobSiteId, UUID projectId) {
        if (jobSiteId == null) {
            return null;
        }
        return jobSites.findById(jobSiteId).filter(site -> site.getProjectId().equals(projectId))
                .map(site -> new IdName(site.getId(), site.getName()))
                .orElseThrow(() -> ApiException.invalidField("jobSiteId", FieldErrorCode.INVALID));
    }

    /** The team of an assignment; it exists, since deleting a team deletes its assignments. */
    private static Team team(Map<UUID, Team> teamsById, ProjectTeamAssignment assignment) {
        Team team = teamsById.get(assignment.getTeamId());
        if (team == null) {
            throw new IllegalStateException("Team of team assignment " + assignment.getId() + " is missing");
        }
        return team;
    }

    private static ProjectTeamAssignmentResponse toResponse(ProjectTeamAssignment assignment, Project project,
                                                            Team team, @Nullable IdName site) {
        return new ProjectTeamAssignmentResponse(assignment.getId(), new IdName(project.getId(), project.getName()),
                new IdName(team.getId(), team.getName()), site, assignment.getValidFrom(), assignment.getValidTo(),
                team.getMemberIds().size(), assignment.getCreatedAt(), assignment.getVersion());
    }

    private static void putIfPresent(Map<String, Object> details, String key, @Nullable Object value) {
        if (value != null) {
            details.put(key, value);
        }
    }
}
