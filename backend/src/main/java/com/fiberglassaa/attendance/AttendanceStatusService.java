package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.AttendanceFlag;
import com.fiberglassaa.attendance.api.AttendanceRules;
import com.fiberglassaa.attendance.api.AttendanceState;
import com.fiberglassaa.attendance.api.AttendanceStatusResponse;
import com.fiberglassaa.attendance.api.LastCompletedSession;
import com.fiberglassaa.attendance.api.OpenIssue;
import com.fiberglassaa.attendance.api.OpenIssueType;
import com.fiberglassaa.attendance.api.OpenSession;
import com.fiberglassaa.attendance.api.TeamMemberStatusResponse;
import com.fiberglassaa.attendance.api.TodaySummary;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.JobSiteRef;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.EmployeeFilter;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.corrections.CorrectionQueries;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.organization.AssignedJobSite;
import com.fiberglassaa.organization.AssignmentDirectory;
import com.fiberglassaa.organization.AttendancePolicy;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.TeamDirectory;
import com.fiberglassaa.scheduling.WorkCalendarService;
import com.fiberglassaa.timesheet.TimesheetService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The server's view of "now" for the Home screen and for supervisors: state, today's totals in the
 * employee's time zone, live flags and open issues. Timers are derived from timestamps.
 */
@Service
public class AttendanceStatusService {

    private static final Sort DEFAULT_SORT = Sort.by("displayName");

    private final AccessScope accessScope;
    private final EmployeeDirectory employees;
    private final CompanySettingsService settings;
    private final WorkCalendarService workCalendar;
    private final AssignmentDirectory assignments;
    private final TeamDirectory teams;
    private final AttendanceRecords records;
    private final AttendanceMaintenance maintenance;
    private final TimesheetService timesheets;
    private final CorrectionQueries corrections;
    private final Clock clock;

    AttendanceStatusService(AccessScope accessScope, EmployeeDirectory employees, CompanySettingsService settings,
                            WorkCalendarService workCalendar, AssignmentDirectory assignments, TeamDirectory teams,
                            AttendanceRecords records, AttendanceMaintenance maintenance, TimesheetService timesheets,
                            CorrectionQueries corrections, Clock clock) {
        this.accessScope = accessScope;
        this.employees = employees;
        this.settings = settings;
        this.workCalendar = workCalendar;
        this.assignments = assignments;
        this.teams = teams;
        this.records = records;
        this.maintenance = maintenance;
        this.timesheets = timesheets;
        this.corrections = corrections;
        this.clock = clock;
    }

    /** Today's state of the signed-in employee. Applies a due auto-stop first. */
    @Transactional(readOnly = true)
    public AttendanceStatusResponse myStatus() {
        UUID me = accessScope.currentEmployeeId();
        accessScope.require(ScopedPermission.ATTENDANCE_READ, me);
        maintenance.refreshIfDue(me);
        return snapshot(employees.get(me), settings.attendancePolicy());
    }

    /** Snapshot after the caller changed the employee's attendance (sync response). */
    @Transactional(readOnly = true)
    public AttendanceStatusResponse snapshot(EmployeeInfo employee, AttendancePolicy policy) {
        Instant now = clock.instant();
        Optional<SessionView> open = records.openSession(employee.id());
        LocalDate workDay = open.map(SessionView::workDate).orElse(employee.today(clock));
        List<SessionView> sessionsOfDay = records.sessions(employee.id(), workDay, workDay);
        int target = workCalendar.targetMinutes(employee.id(), workDay);
        LiveDay day = liveDay(open.orElse(null), sessionsOfDay, target, policy, now);

        Set<UUID> pendingSessions = corrections.pendingSessionIds(employee.id());
        List<OpenIssue> issues = records.missingClockOuts(List.of(employee.id())).stream()
                .filter(session -> !pendingSessions.contains(session.id()))
                .map(AttendanceStatusService::issue)
                .toList();

        return new AttendanceStatusResponse(day.state(), open.map(this::openSession).orElse(null),
                new TodaySummary(workDay, day.workedMinutes(), day.breakMinutes(), target, day.firstStartAt()),
                timesheets.weekSummary(employee, workDay), day.flags(), issues,
                lastCompleted(sessionsOfDay, now), suggestedJobSite(employee), rules(policy, target), now);
    }

    /**
     * The current state of each given employee whose attendance the caller may read, as the live status shows it:
     * WORKING or ON_BREAK with an open session (a session that crossed midnight still counts), NOT_WORKING
     * otherwise. Employees outside the caller's attendance.read scope are left out. One query for all of them.
     */
    @Transactional(readOnly = true)
    public Map<UUID, AttendanceState> currentStates(Collection<UUID> employeeIds) {
        EmployeeFilter filter = accessScope.filterFor(ScopedPermission.ATTENDANCE_READ);
        Set<UUID> readable = new HashSet<>();
        for (UUID employeeId : employeeIds) {
            if (filter.allows(employeeId)) {
                readable.add(employeeId);
            }
        }
        Map<UUID, SessionView> open = records.openSessionsOf(readable);
        Map<UUID, AttendanceState> states = new HashMap<>();
        for (UUID employeeId : readable) {
            SessionView session = open.get(employeeId);
            states.put(employeeId, session == null ? AttendanceState.NOT_WORKING
                    : session.onBreak() ? AttendanceState.ON_BREAK : AttendanceState.WORKING);
        }
        return states;
    }

    /** Live status of the employees the caller may see (attendance.read.team/all), by name. */
    @Transactional(readOnly = true)
    public PageResponse<TeamMemberStatusResponse> teamStatus(@Nullable UUID teamId, Pageable pageable) {
        Pageable page = Pagination.restrictSort(pageable, Set.of("displayName"), DEFAULT_SORT);
        EmployeeFilter filter = accessScope.filterFor(ScopedPermission.ATTENDANCE_READ);
        if (filter.isEmpty()) {
            return PageResponse.of(new PageImpl<>(List.<TeamMemberStatusResponse>of(), page, 0));
        }
        Collection<UUID> candidates = filter.all() ? employees.activeEmployeeIds() : filter.employeeIds();
        Set<UUID> ids = new HashSet<>(candidates);
        if (teamId != null) {
            ids.retainAll(teams.membersOf(List.of(teamId)));
        }
        ids.removeIf(id -> !filter.allows(id));
        boolean descending = page.getSort().stream().anyMatch(Sort.Order::isDescending);
        Comparator<EmployeeInfo> byName = Comparator.comparing(EmployeeInfo::displayName, String.CASE_INSENSITIVE_ORDER)
                .thenComparing(EmployeeInfo::employeeNumber);
        List<EmployeeInfo> visible = employees.findAll(ids).values().stream()
                .filter(EmployeeInfo::active)
                .sorted(descending ? byName.reversed() : byName)
                .toList();
        int from = (int) Math.min(page.getOffset(), visible.size());
        int to = Math.min(from + page.getPageSize(), visible.size());
        List<EmployeeInfo> pageEmployees = visible.subList(from, to);
        List<TeamMemberStatusResponse> items = memberStatuses(pageEmployees);
        return PageResponse.of(new PageImpl<>(items, page, visible.size()));
    }

    private List<TeamMemberStatusResponse> memberStatuses(List<EmployeeInfo> pageEmployees) {
        if (pageEmployees.isEmpty()) {
            return List.of();
        }
        Instant now = clock.instant();
        AttendancePolicy policy = settings.attendancePolicy();
        List<UUID> ids = pageEmployees.stream().map(EmployeeInfo::id).toList();
        Map<UUID, SessionView> open = records.openSessionsOf(ids);
        Map<UUID, IdName> teamsOf = teams.teamsOf(ids);
        List<SessionView> missing = records.missingClockOuts(ids);
        LocalDate earliest = null;
        LocalDate latest = null;
        for (EmployeeInfo employee : pageEmployees) {
            LocalDate workDay = workDay(employee, open.get(employee.id()));
            earliest = earliest == null || workDay.isBefore(earliest) ? workDay : earliest;
            latest = latest == null || workDay.isAfter(latest) ? workDay : latest;
        }
        Map<UUID, List<SessionView>> sessions = records.sessionsOf(ids, earliest, latest);
        Set<UUID> jobSiteIds = new HashSet<>();
        open.values().forEach(session -> {
            if (session.jobSiteId() != null) {
                jobSiteIds.add(session.jobSiteId());
            }
        });
        Map<UUID, JobSiteRef> jobSites = assignments.jobSiteRefs(jobSiteIds);

        List<TeamMemberStatusResponse> items = new ArrayList<>();
        for (EmployeeInfo employee : pageEmployees) {
            SessionView session = open.get(employee.id());
            LocalDate workDay = workDay(employee, session);
            List<SessionView> sessionsOfDay = sessions.getOrDefault(employee.id(), List.of()).stream()
                    .filter(s -> s.workDate().equals(workDay))
                    .toList();
            int target = workCalendar.targetMinutes(employee.id(), workDay);
            LiveDay day = liveDay(session, sessionsOfDay, target, policy, now);
            List<OpenIssue> issues = missing.stream()
                    .filter(s -> s.employeeId().equals(employee.id()))
                    .map(AttendanceStatusService::issue)
                    .toList();
            items.add(new TeamMemberStatusResponse(employee.toRef(), teamsOf.get(employee.id()), day.state(),
                    session == null ? null : session.startedAt(),
                    session == null ? null : session.currentBreakStartedAt(),
                    session == null || session.jobSiteId() == null ? null : jobSites.get(session.jobSiteId()),
                    day.workedMinutes(), day.breakMinutes(), day.flags(), issues));
        }
        return items;
    }

    private LocalDate workDay(EmployeeInfo employee, @Nullable SessionView open) {
        return open != null ? open.workDate() : employee.today(clock);
    }

    /** Totals and flags of the current working day. */
    private record LiveDay(AttendanceState state, int workedMinutes, int breakMinutes, @Nullable Instant firstStartAt,
                           List<AttendanceFlag> flags) {
    }

    static LiveDay liveDay(@Nullable SessionView open, List<SessionView> sessionsOfDay, int targetMinutes,
                           AttendancePolicy policy, Instant now) {
        int worked = 0;
        int breaks = 0;
        Instant firstStart = null;
        for (SessionView session : sessionsOfDay) {
            worked += SessionMath.workedMinutes(session, now);
            breaks += SessionMath.breakMinutes(session, now);
            if (firstStart == null || session.startedAt().isBefore(firstStart)) {
                firstStart = session.startedAt();
            }
        }
        AttendanceState state = open == null ? AttendanceState.NOT_WORKING
                : open.onBreak() ? AttendanceState.ON_BREAK : AttendanceState.WORKING;
        boolean running = open != null && !open.overdue();
        int rest = SessionMath.minutes(SessionMath.restSeconds(sessionsOfDay, now));

        List<AttendanceFlag> flags = new ArrayList<>();
        if (state == AttendanceState.WORKING && running
                && ((worked >= policy.breakAfterMinutes() && rest < policy.breakRequiredMinutes())
                || (worked >= policy.extendedBreakAfterMinutes() && rest < policy.extendedBreakRequiredMinutes()))) {
            flags.add(AttendanceFlag.BREAK_DUE);
        }
        if (worked > targetMinutes) {
            flags.add(AttendanceFlag.OVERTIME);
        }
        if (running && worked >= policy.nearLimitMinutes() && worked < policy.dailyLimitMinutes()) {
            flags.add(AttendanceFlag.NEAR_LIMIT);
        }
        if (running && worked >= policy.dailyLimitMinutes() && !open.limitConfirmed()) {
            flags.add(AttendanceFlag.LIMIT_CHECK);
        }
        return new LiveDay(state, worked, breaks, firstStart, List.copyOf(flags));
    }

    private OpenSession openSession(SessionView session) {
        JobSiteRef jobSite = session.jobSiteId() == null ? null
                : assignments.jobSiteRef(session.jobSiteId()).orElse(null);
        return new OpenSession(session.id(), session.startedAt(), jobSite, session.startLocationStatus(),
                session.breaks(), session.currentBreakStartedAt());
    }

    private @Nullable LastCompletedSession lastCompleted(List<SessionView> sessionsOfDay, Instant now) {
        SessionView last = null;
        for (SessionView session : sessionsOfDay) {
            if (session.clockOutAt() != null && (last == null || session.startedAt().isAfter(last.startedAt()))) {
                last = session;
            }
        }
        if (last == null || last.clockOutAt() == null) {
            return null;
        }
        JobSiteRef jobSite = last.jobSiteId() == null ? null : assignments.jobSiteRef(last.jobSiteId()).orElse(null);
        return new LastCompletedSession(last.id(), last.startedAt(), last.clockOutAt(),
                SessionMath.workedMinutes(last, now), SessionMath.breakMinutes(last, now), jobSite,
                last.stopLocationStatus());
    }

    /** The job site used last if it is still assigned today, else the first assignment of today. */
    private @Nullable JobSiteRef suggestedJobSite(EmployeeInfo employee) {
        List<AssignedJobSite> assigned = assignments.assignedJobSites(employee.id(), employee.today(clock));
        if (assigned.isEmpty()) {
            return null;
        }
        Optional<UUID> lastUsed = records.lastUsedJobSite(employee.id());
        return assigned.stream()
                .filter(site -> lastUsed.isPresent() && site.id().equals(lastUsed.get()))
                .findFirst()
                .orElse(assigned.getFirst())
                .toRef();
    }

    private static OpenIssue issue(SessionView session) {
        return new OpenIssue(OpenIssueType.MISSING_CLOCK_OUT, session.workDate(), session.id(), session.startedAt());
    }

    private static AttendanceRules rules(AttendancePolicy policy, int targetMinutes) {
        return new AttendanceRules(policy.breakAfterMinutes(), policy.breakRequiredMinutes(),
                policy.extendedBreakAfterMinutes(), policy.extendedBreakRequiredMinutes(), policy.minBreakSeconds(),
                targetMinutes, policy.nearLimitMinutes(), policy.dailyLimitMinutes(), policy.locationRequiredToStart(),
                policy.autoStopUnconfirmedAtMidnight());
    }
}
