package com.fiberglassaa.dashboard;

import com.fiberglassaa.attendance.AttendanceMaintenance;
import com.fiberglassaa.attendance.AttendanceRecords;
import com.fiberglassaa.attendance.SessionView;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.EmployeeFilter;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.corrections.CorrectionQueries;
import com.fiberglassaa.dashboard.OverviewCalculator.EmployeeLeave;
import com.fiberglassaa.dashboard.OverviewCalculator.EmployeeToday;
import com.fiberglassaa.briefings.BriefingService;
import com.fiberglassaa.dashboard.api.DashboardAttendance;
import com.fiberglassaa.dashboard.api.DashboardCompliance;
import com.fiberglassaa.dashboard.api.DashboardLeave;
import com.fiberglassaa.dashboard.api.DashboardOverviewResponse;
import com.fiberglassaa.dashboard.api.DashboardSiteReports;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.leave.EmployeeLeaveDay;
import com.fiberglassaa.leave.LeaveCalendarService;
import com.fiberglassaa.leave.LeaveDirectory;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.organization.TeamDirectory;
import com.fiberglassaa.qualifications.QualificationService;
import com.fiberglassaa.qualifications.api.QualificationSummaryResponse;
import com.fiberglassaa.scheduling.Holiday;
import com.fiberglassaa.scheduling.WorkCalendar;
import com.fiberglassaa.scheduling.WorkCalendarService;
import com.fiberglassaa.sitereports.SiteReportService;
import com.fiberglassaa.timesheet.TimesheetService;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

/**
 * Counts for the dashboard start page. Read-only aggregation over other modules' services; every part uses the
 * caller's scope of its own permission (TEAM or ALL), so a supervisor only ever counts their teams. No transaction
 * of its own: each service call reads in its own, so nothing loaded before a due auto-stop is read back stale.
 */
@Service
public class DashboardService {

    private final AccessScope accessScope;
    private final EmployeeDirectory employees;
    private final TeamDirectory teams;
    private final AttendanceRecords attendance;
    private final AttendanceMaintenance maintenance;
    private final WorkCalendarService workCalendar;
    private final LeaveCalendarService leaveCalendar;
    private final LeaveDirectory leaveRequests;
    private final CorrectionQueries corrections;
    private final TimesheetService timesheets;
    private final QualificationService qualifications;
    private final BriefingService briefings;
    private final SiteReportService siteReports;
    private final Clock clock;

    DashboardService(AccessScope accessScope, EmployeeDirectory employees, TeamDirectory teams,
                     AttendanceRecords attendance, AttendanceMaintenance maintenance, WorkCalendarService workCalendar,
                     LeaveCalendarService leaveCalendar, LeaveDirectory leaveRequests, CorrectionQueries corrections,
                     TimesheetService timesheets, QualificationService qualifications, BriefingService briefings,
                     SiteReportService siteReports, Clock clock) {
        this.accessScope = accessScope;
        this.employees = employees;
        this.teams = teams;
        this.attendance = attendance;
        this.maintenance = maintenance;
        this.workCalendar = workCalendar;
        this.leaveCalendar = leaveCalendar;
        this.leaveRequests = leaveRequests;
        this.corrections = corrections;
        this.timesheets = timesheets;
        this.qualifications = qualifications;
        this.briefings = briefings;
        this.siteReports = siteReports;
        this.clock = clock;
    }

    /**
     * FORBIDDEN when the caller holds none of the overview's permissions with TEAM or ALL scope (nor
     * sitereports.read). A team outside the caller's scope counts nobody; site reports ignore the team.
     */
    public DashboardOverviewResponse overview(@Nullable UUID teamId) {
        Set<UUID> teamMembers = teamId == null ? null : teams.membersOf(List.of(teamId));
        List<EmployeeInfo> attendanceScope = inScope(ScopedPermission.ATTENDANCE_READ, teamMembers);
        List<EmployeeInfo> resolveScope = inScope(ScopedPermission.ATTENDANCE_RESOLVE, teamMembers);
        List<EmployeeInfo> approveCorrectionsScope = inScope(ScopedPermission.CORRECTIONS_APPROVE, teamMembers);
        List<EmployeeInfo> approveLeaveScope = inScope(ScopedPermission.LEAVE_APPROVE, teamMembers);
        List<EmployeeInfo> readLeaveScope = inScope(ScopedPermission.LEAVE_READ, teamMembers);
        List<EmployeeInfo> timesheetScope = inScope(ScopedPermission.TIMESHEETS_READ, teamMembers);
        DashboardCompliance compliance = compliance(teamId, teamMembers);
        DashboardSiteReports reports = siteReports.overviewCounts()
                .map(counts -> new DashboardSiteReports(counts.missingYesterday(), counts.submittedToday()))
                .orElse(null);
        if (attendanceScope == null && resolveScope == null && approveCorrectionsScope == null
                && approveLeaveScope == null && readLeaveScope == null && timesheetScope == null
                && compliance == null && reports == null) {
            throw ApiException.forbidden();
        }
        return new DashboardOverviewResponse(clock.instant(),
                attendanceScope == null ? null : attendanceNow(attendanceScope),
                attendanceScope == null ? null : attendance.missingClockOuts(ids(attendanceScope)).size(),
                resolveScope == null ? null : Math.toIntExact(attendance.countEventsNeedingReview(ids(resolveScope))),
                approveCorrectionsScope == null ? null
                        : Math.toIntExact(corrections.countPending(ids(approveCorrectionsScope))),
                approveLeaveScope == null ? null : Math.toIntExact(leaveRequests.countPending(ids(approveLeaveScope))),
                readLeaveScope == null ? null : leaveOutlook(readLeaveScope),
                timesheetScope == null ? null : overtimeThisWeek(timesheetScope),
                compliance, reports);
    }

    /** Null when the caller reads neither qualifications nor briefings of others. */
    private @Nullable DashboardCompliance compliance(@Nullable UUID teamId, @Nullable Set<UUID> teamMembers) {
        QualificationSummaryResponse summary = qualifications.overviewSummary(teamId).orElse(null);
        BriefingService.OverviewCounts briefingCounts = briefings.overviewCounts(teamMembers).orElse(null);
        if (summary == null && briefingCounts == null) {
            return null;
        }
        return new DashboardCompliance(
                summary == null ? null : Math.toIntExact(summary.expiringSoon()),
                summary == null ? null : Math.toIntExact(summary.expired()),
                briefingCounts == null ? null : briefingCounts.overdueRecipients(),
                briefingCounts == null ? null : briefingCounts.open());
    }

    /** Active employees the caller may use the permission on, or null without TEAM/ALL scope. */
    private @Nullable List<EmployeeInfo> inScope(ScopedPermission permission, @Nullable Set<UUID> teamMembers) {
        Scope scope = accessScope.scopeOf(permission).orElse(Scope.SELF);
        if (scope == Scope.SELF) {
            return null;
        }
        EmployeeFilter filter = accessScope.filterFor(permission);
        Set<UUID> ids = new HashSet<>(filter.all() ? employees.activeEmployeeIds() : filter.employeeIds());
        if (teamMembers != null) {
            ids.retainAll(teamMembers);
        }
        ids.removeIf(id -> !filter.allows(id));
        return employees.findAll(ids).values().stream().filter(EmployeeInfo::active).toList();
    }

    private DashboardAttendance attendanceNow(List<EmployeeInfo> scope) {
        if (scope.isEmpty()) {
            return new DashboardAttendance(0, 0, 0);
        }
        List<UUID> ids = ids(scope);
        Map<UUID, SessionView> open = attendance.openSessionsOf(ids);
        boolean stopped = false;
        for (UUID employeeId : open.keySet()) {
            stopped |= maintenance.refreshIfDue(employeeId);
        }
        if (stopped) {
            open = attendance.openSessionsOf(ids);
        }
        Map<UUID, LocalDate> today = todayOf(scope);
        LocalDate first = min(today.values());
        LocalDate last = max(today.values());
        Set<UUID> workedToday = attendance.sessionsOf(ids, first, last).entrySet().stream()
                .filter(entry -> entry.getValue().stream()
                        .anyMatch(session -> session.workDate().equals(today.get(entry.getKey()))))
                .map(Map.Entry::getKey)
                .collect(Collectors.toSet());
        Set<UUID> onLeave = approvedLeaveOn(ids, today);
        Map<String, WorkCalendar> calendars = new HashMap<>();
        List<EmployeeToday> facts = new ArrayList<>(scope.size());
        for (EmployeeInfo employee : scope) {
            LocalDate day = today.get(employee.id());
            WorkCalendar calendar = calendars.computeIfAbsent(employee.workScheduleId() + "|" + employee.holidayRegion(),
                    key -> calendar(employee, first, last));
            boolean scheduled = employee.employedOn(day) && calendar.targetMinutes(day) > 0;
            facts.add(new EmployeeToday(OverviewCalculator.state(open.get(employee.id())),
                    workedToday.contains(employee.id()), scheduled, onLeave.contains(employee.id())));
        }
        return OverviewCalculator.attendance(facts);
    }

    private DashboardLeave leaveOutlook(List<EmployeeInfo> scope) {
        if (scope.isEmpty()) {
            return new DashboardLeave(0, 0);
        }
        Map<UUID, LocalDate> today = todayOf(scope);
        Map<UUID, List<EmployeeLeaveDay>> days = leaveCalendar.leaveDaysOf(ids(scope), min(today.values()),
                max(today.values()).plusDays(7));
        return OverviewCalculator.leave(scope.stream()
                .map(employee -> new EmployeeLeave(today.get(employee.id()),
                        days.getOrDefault(employee.id(), List.of()).stream()
                                .filter(day -> day.status() == LeaveRequestStatus.APPROVED)
                                .map(EmployeeLeaveDay::date)
                                .toList()))
                .toList());
    }

    /** Sum of each employee's overtime in their current ISO week, computed like their week view. */
    private int overtimeThisWeek(List<EmployeeInfo> scope) {
        Map<LocalDate, List<EmployeeInfo>> byMonday = scope.stream()
                .collect(Collectors.groupingBy(employee -> employee.today(clock).with(DayOfWeek.MONDAY)));
        int total = 0;
        for (Map.Entry<LocalDate, List<EmployeeInfo>> week : byMonday.entrySet()) {
            total += timesheets.periodSummaries(week.getValue(), week.getKey(), week.getKey().plusDays(6)).values()
                    .stream().mapToInt(summary -> summary.totals().overtimeMinutes()).sum();
        }
        return total;
    }

    private Set<UUID> approvedLeaveOn(List<UUID> ids, Map<UUID, LocalDate> today) {
        return leaveCalendar.leaveDaysOf(ids, min(today.values()), max(today.values())).entrySet().stream()
                .filter(entry -> entry.getValue().stream().anyMatch(day -> day.status() == LeaveRequestStatus.APPROVED
                        && day.date().equals(today.get(entry.getKey()))))
                .map(Map.Entry::getKey)
                .collect(Collectors.toSet());
    }

    private WorkCalendar calendar(EmployeeInfo employee, LocalDate from, LocalDate to) {
        Map<LocalDate, String> holidays = new HashMap<>();
        for (Holiday holiday : workCalendar.holidays(employee.holidayRegion(), from, to)) {
            holidays.put(holiday.date(), holiday.name());
        }
        return new WorkCalendar(workCalendar.schedule(employee.workScheduleId()).minutesByDay(), holidays);
    }

    private Map<UUID, LocalDate> todayOf(List<EmployeeInfo> scope) {
        Map<UUID, LocalDate> today = new HashMap<>();
        scope.forEach(employee -> today.put(employee.id(), employee.today(clock)));
        return today;
    }

    private static List<UUID> ids(List<EmployeeInfo> scope) {
        return scope.stream().map(EmployeeInfo::id).toList();
    }

    private static LocalDate min(Collection<LocalDate> dates) {
        return dates.stream().min(Comparator.naturalOrder()).orElseThrow();
    }

    private static LocalDate max(Collection<LocalDate> dates) {
        return dates.stream().max(Comparator.naturalOrder()).orElseThrow();
    }
}
