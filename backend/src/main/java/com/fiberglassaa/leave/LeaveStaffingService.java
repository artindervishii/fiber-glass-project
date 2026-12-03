package com.fiberglassaa.leave;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.leave.api.LeaveCalendarStaffingResponse;
import com.fiberglassaa.leave.api.LeaveRequestStaffingResponse;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.TeamDirectory;
import com.fiberglassaa.organization.TeamDirectory.TeamStaffing;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Staffing rules: a team's minimum crew on site against its members' leave. Counts use the team's active members
 * as they are now.
 */
@Service
class LeaveStaffingService {

    private final LeaveRequestRepository requests;
    private final TeamDirectory teams;
    private final EmployeeDirectory employees;
    private final CompanySettingsService settings;
    private final AccessScope accessScope;

    LeaveStaffingService(LeaveRequestRepository requests, TeamDirectory teams, EmployeeDirectory employees,
                         CompanySettingsService settings, AccessScope accessScope) {
        this.requests = requests;
        this.teams = teams;
        this.employees = employees;
        this.settings = settings;
        this.accessScope = accessScope;
    }

    /** The request's team if it were approved. */
    record RequestStaffing(@Nullable TeamStaffing team, int members, List<StaffingCalculator.RequestDay> days) {

        boolean conflict() {
            return days.stream().anyMatch(StaffingCalculator.RequestDay::belowMinimum);
        }
    }

    @Transactional(readOnly = true)
    public LeaveRequestStaffingResponse ofRequest(UUID leaveRequestId) {
        LeaveRequest leave = requests.findById(leaveRequestId)
                .orElseThrow(() -> ApiException.notFound("Leave request not found."));
        accessScope.require(ScopedPermission.LEAVE_READ, leave.getEmployeeId());
        RequestStaffing staffing = staffing(leave);
        TeamStaffing team = staffing.team();
        return new LeaveRequestStaffingResponse(team == null ? null : team.team(),
                team == null ? null : team.minCrew(), staffing.members(), settings.staffingWarning(),
                staffing.conflict(), staffing.days().stream()
                .map(day -> new LeaveRequestStaffingResponse.Day(day.date(), day.onSite(), day.onSiteWithoutRequest(),
                        day.belowMinimum()))
                .toList());
    }

    RequestStaffing staffing(LeaveRequest leave) {
        Optional<TeamStaffing> found = teams.staffingOf(leave.getEmployeeId());
        List<LocalDate> dates = leave.getDays().stream().map(LeaveRequestDay::getDate).sorted().toList();
        if (found.isEmpty() || dates.isEmpty()) {
            return new RequestStaffing(found.orElse(null), found.map(team -> active(team.members()).size()).orElse(0),
                    List.of());
        }
        TeamStaffing team = found.get();
        Set<UUID> members = active(team.members());
        List<EmployeeLeaveDay> approved = members.isEmpty() ? List.of()
                : requests.findLeaveDaysOf(members, List.of(LeaveRequestStatus.APPROVED), dates.getFirst(),
                dates.getLast());
        return new RequestStaffing(team, members.size(), StaffingCalculator.requestDays(leave.getEmployeeId(), dates,
                members, team.minCrew(), approved));
    }

    /**
     * FORBIDDEN without leave.read; supervisors see the teams they supervise, leave.read.all every team. Period up
     * to {@link LeaveCalendarViewService#MAX_PERIOD_DAYS} days.
     */
    @Transactional(readOnly = true)
    public LeaveCalendarStaffingResponse ofCalendar(LocalDate from, LocalDate to, @Nullable UUID teamId) {
        if (to.isBefore(from)) {
            throw ApiException.invalidField("to", FieldErrorCode.INVALID);
        }
        if (ChronoUnit.DAYS.between(from, to) + 1 > LeaveCalendarViewService.MAX_PERIOD_DAYS) {
            throw ApiException.invalidField("to", FieldErrorCode.TOO_LARGE);
        }
        Scope scope = accessScope.scopeOf(ScopedPermission.LEAVE_READ).orElseThrow(ApiException::forbidden);
        Collection<UUID> wanted;
        if (scope == Scope.ALL) {
            wanted = teamId == null ? null : List.of(teamId);
        } else if (scope == Scope.TEAM) {
            Set<UUID> supervised = teams.teamsSupervisedBy(accessScope.currentEmployeeId()).stream()
                    .map(team -> team.id()).collect(Collectors.toSet());
            wanted = teamId == null ? supervised : supervised.contains(teamId) ? List.of(teamId) : List.of();
        } else {
            throw ApiException.forbidden();
        }
        List<TeamStaffing> found = wanted != null && wanted.isEmpty() ? List.of() : teams.staffingOfTeams(wanted);
        Set<UUID> everyone = new HashSet<>();
        found.forEach(team -> everyone.addAll(team.members()));
        Set<UUID> active = active(everyone);
        List<EmployeeLeaveDay> leave = active.isEmpty() ? List.of()
                : requests.findLeaveDaysOf(active, List.of(LeaveRequestStatus.PENDING, LeaveRequestStatus.APPROVED),
                from, to);
        return new LeaveCalendarStaffingResponse(from, to, settings.staffingWarning(), found.stream().map(team -> {
            Set<UUID> members = new HashSet<>(team.members());
            members.retainAll(active);
            return new LeaveCalendarStaffingResponse.Team(team.team(), team.minCrew(), members.size(),
                    StaffingCalculator.teamDays(members, team.minCrew(), leave).stream()
                            .map(day -> new LeaveCalendarStaffingResponse.Day(day.date(), day.approvedAbsent(),
                                    day.pendingAbsent(), day.onSite(), day.onSiteIfPendingApproved(),
                                    day.belowMinimum(), day.belowMinimumIfPendingApproved()))
                            .toList());
        }).toList());
    }

    private Set<UUID> active(Collection<UUID> employeeIds) {
        if (employeeIds.isEmpty()) {
            return Set.of();
        }
        return employees.findAll(employeeIds).values().stream().filter(EmployeeInfo::active).map(EmployeeInfo::id)
                .collect(Collectors.toSet());
    }
}
