package com.fiberglassaa.organization;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.api.Versions;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ApiFieldError;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.organization.api.CreateTeamRequest;
import com.fiberglassaa.organization.api.TeamResponse;
import com.fiberglassaa.organization.api.TeamSummaryResponse;
import com.fiberglassaa.organization.api.UpdateTeamRequest;
import java.time.Clock;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Teams, members and supervisors. An employee belongs to at most one team. */
@Service
public class TeamService {

    private static final Set<String> SORTABLE = Set.of("name", "createdAt");
    private static final UUID NO_ID = new UUID(0, 0);

    private final TeamRepository teams;
    private final TeamDirectory directory;
    private final EmployeeDirectory employees;
    private final AccessScope accessScope;
    private final ProjectTeamService projectTeams;
    private final AuditService audit;
    private final Clock clock;

    public TeamService(TeamRepository teams, TeamDirectory directory, EmployeeDirectory employees,
                       AccessScope accessScope, ProjectTeamService projectTeams, AuditService audit, Clock clock) {
        this.teams = teams;
        this.directory = directory;
        this.employees = employees;
        this.accessScope = accessScope;
        this.projectTeams = projectTeams;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PageResponse<TeamSummaryResponse> list(@Nullable Boolean active, Pageable pageable) {
        Pageable page = Pagination.restrictSort(pageable, SORTABLE, Sort.by("name"));
        boolean all = readsAllTeams();
        Set<UUID> visible = all ? Set.of(NO_ID) : supervisedTeamIds();
        if (!all && visible.isEmpty()) {
            return PageResponse.of(Page.empty(page));
        }
        Page<Team> result = teams.search(all, visible, active, page);
        List<UUID> ids = result.map(Team::getId).getContent();
        Map<UUID, Integer> counts = TeamRepositoryCounts.memberCounts(teams, ids);
        Map<UUID, List<UUID>> supervisors = TeamRepositoryCounts.supervisors(teams, ids);
        Set<UUID> supervisorIds = new HashSet<>();
        supervisors.values().forEach(supervisorIds::addAll);
        Map<UUID, EmployeeRef> refs = employees.refs(supervisorIds);
        return PageResponse.of(result, team -> OrganizationMapper.teamSummary(team, counts.getOrDefault(team.getId(), 0),
                OrganizationMapper.refs(supervisors.getOrDefault(team.getId(), List.of()), refs)));
    }

    @Transactional(readOnly = true)
    public TeamResponse get(UUID teamId) {
        Team team = load(teamId);
        if (!readsAllTeams() && !team.getSupervisorIds().contains(accessScope.currentEmployeeId())) {
            throw ApiException.forbidden();
        }
        return toResponse(team);
    }

    @Transactional
    public TeamResponse create(CreateTeamRequest request) {
        accessScope.require(GlobalPermission.TEAMS_MANAGE);
        if (teams.existsByNameIgnoreCase(request.name().strip())) {
            throw duplicateName();
        }
        Team team = new Team(request.name().strip(), request.description(), clock.instant());
        if (request.minCrew() != null && request.minCrew() > 0) {
            team.setMinCrew(request.minCrew(), clock.instant());
        }
        team = teams.save(team);
        audit.record("TEAM_CREATED", "TEAM", team.getId(), null, Map.of("name", team.getName()));
        return toResponse(team);
    }

    @Transactional
    public TeamResponse update(UUID teamId, UpdateTeamRequest request) {
        accessScope.require(GlobalPermission.TEAMS_MANAGE);
        Team team = load(teamId);
        Versions.require(team.getVersion(), request.version());
        String name = request.name().strip();
        if (!name.equalsIgnoreCase(team.getName()) && teams.existsByNameIgnoreCase(name)) {
            throw duplicateName();
        }
        team.update(name, request.description(), request.active(), clock.instant());
        if (request.minCrew() != null) {
            team.setMinCrew(request.minCrew() == 0 ? null : request.minCrew(), clock.instant());
        }
        teams.saveAndFlush(team);
        audit.record("TEAM_UPDATED", "TEAM", teamId, null, Map.of("name", name, "active", request.active()));
        return toResponse(team);
    }

    @Transactional
    public void delete(UUID teamId) {
        accessScope.require(GlobalPermission.TEAMS_MANAGE);
        Team team = load(teamId);
        if (!team.getMemberIds().isEmpty()) {
            throw ApiException.conflict("The team still has members.");
        }
        teams.delete(team);
        audit.record("TEAM_DELETED", "TEAM", teamId, null, Map.of("name", team.getName()));
    }

    @Transactional
    public TeamResponse addMember(UUID teamId, UUID employeeId) {
        accessScope.require(GlobalPermission.TEAMS_MANAGE);
        placeMember(teamId, employeeId);
        return toResponse(load(teamId));
    }

    /** Moves the employee into the team (out of their previous one). Callers check permissions. */
    @Transactional
    public void placeMember(UUID teamId, UUID employeeId) {
        Team team = load(teamId);
        requireEmployee(employeeId);
        Optional<Team> previous = teams.findTeamOfMember(employeeId);
        if (previous.isPresent() && previous.get().getId().equals(teamId)) {
            return;
        }
        previous.ifPresent(old -> {
            old.removeMember(employeeId, clock.instant());
            // Delete the old membership row before inserting the new one (one team per employee).
            teams.flush();
            projectTeams.memberLeft(old.getId(), employeeId);
        });
        team.addMember(employeeId, clock.instant());
        projectTeams.memberJoined(teamId, employeeId);
        audit.record("TEAM_MEMBER_ADDED", "TEAM", teamId, employeeId,
                previous.<Map<String, Object>>map(old -> Map.of("fromTeamId", old.getId())).orElse(Map.of()));
    }

    @Transactional
    public TeamResponse removeMember(UUID teamId, UUID employeeId) {
        accessScope.require(GlobalPermission.TEAMS_MANAGE);
        Team team = load(teamId);
        if (team.removeMember(employeeId, clock.instant())) {
            projectTeams.memberLeft(teamId, employeeId);
            audit.record("TEAM_MEMBER_REMOVED", "TEAM", teamId, employeeId, Map.of());
        }
        return toResponse(team);
    }

    @Transactional
    public TeamResponse addSupervisor(UUID teamId, UUID employeeId) {
        accessScope.require(GlobalPermission.TEAMS_MANAGE);
        Team team = load(teamId);
        requireEmployee(employeeId);
        if (team.addSupervisor(employeeId, clock.instant())) {
            audit.record("TEAM_SUPERVISOR_ADDED", "TEAM", teamId, employeeId, Map.of());
        }
        return toResponse(team);
    }

    @Transactional
    public TeamResponse removeSupervisor(UUID teamId, UUID employeeId) {
        accessScope.require(GlobalPermission.TEAMS_MANAGE);
        Team team = load(teamId);
        if (team.removeSupervisor(employeeId, clock.instant())) {
            audit.record("TEAM_SUPERVISOR_REMOVED", "TEAM", teamId, employeeId, Map.of());
        }
        return toResponse(team);
    }

    private boolean readsAllTeams() {
        return accessScope.has(GlobalPermission.TEAMS_MANAGE)
                || accessScope.scopeOf(ScopedPermission.EMPLOYEES_READ).orElse(Scope.SELF) == Scope.ALL;
    }

    private Set<UUID> supervisedTeamIds() {
        UUID self = currentEmployeeOrNull();
        if (self == null) {
            return Set.of();
        }
        Set<UUID> ids = new HashSet<>();
        directory.teamsSupervisedBy(self).forEach(team -> ids.add(team.id()));
        return ids;
    }

    private @Nullable UUID currentEmployeeOrNull() {
        try {
            return accessScope.currentEmployeeId();
        } catch (ApiException noEmployee) {
            return null;
        }
    }

    private TeamResponse toResponse(Team team) {
        Set<UUID> ids = new HashSet<>(team.getMemberIds());
        ids.addAll(team.getSupervisorIds());
        return OrganizationMapper.team(team, employees.refs(ids));
    }

    private Team load(UUID teamId) {
        return teams.findById(teamId).orElseThrow(() -> ApiException.notFound("Team not found."));
    }

    private void requireEmployee(UUID employeeId) {
        if (!employees.exists(employeeId)) {
            throw ApiException.notFound("Employee not found.");
        }
    }

    private static ApiException duplicateName() {
        return new ApiException(ErrorCode.CONFLICT, "Team name already in use.",
                List.of(new ApiFieldError("name", FieldErrorCode.NOT_ALLOWED)));
    }
}
