package com.fiberglassaa.dashboard;

import com.fiberglassaa.attendance.AttendanceRecords;
import com.fiberglassaa.attendance.AttendanceRecords.RecordedPoint;
import com.fiberglassaa.attendance.SessionView;
import com.fiberglassaa.attendance.api.LocationResponse;
import com.fiberglassaa.attendance.api.LocationStatus;
import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.EmployeeFilter;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.dashboard.api.AttendanceMapEntry;
import com.fiberglassaa.dashboard.api.AttendanceMapJobSite;
import com.fiberglassaa.dashboard.api.AttendanceMapPoint;
import com.fiberglassaa.dashboard.api.AttendanceMapResponse;
import com.fiberglassaa.dashboard.api.AttendanceMapState;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.identity.EmployeeQuery;
import com.fiberglassaa.organization.AssignmentDirectory;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.JobSiteLocation;
import com.fiberglassaa.organization.TeamDirectory;
import com.fiberglassaa.timesheet.TimesheetCalculator;
import com.fiberglassaa.timesheet.TimesheetService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

/**
 * The attendance map: the start and stop locations recorded on one work day, for callers with attendance.read
 * team/all. Only what was recorded at WORK_START and WORK_STOP; nothing is tracked in between. Coordinates are never
 * logged, and the audit entry of each call leaves them out.
 */
@Service
public class AttendanceMapService {

    private static final int BATCH = 500;

    private final AccessScope accessScope;
    private final EmployeeDirectory employees;
    private final TeamDirectory teams;
    private final AttendanceRecords records;
    private final TimesheetService timesheets;
    private final AssignmentDirectory assignments;
    private final CompanySettingsService settings;
    private final AuditService audit;
    private final Duration lateSyncAfter;
    private final Clock clock;

    AttendanceMapService(AccessScope accessScope, EmployeeDirectory employees, TeamDirectory teams,
                         AttendanceRecords records, TimesheetService timesheets, AssignmentDirectory assignments,
                         CompanySettingsService settings, AuditService audit,
                         @Value("${app.dashboard.late-sync-after}") Duration lateSyncAfter, Clock clock) {
        this.accessScope = accessScope;
        this.employees = employees;
        this.teams = teams;
        this.records = records;
        this.timesheets = timesheets;
        this.assignments = assignments;
        this.settings = settings;
        this.audit = audit;
        this.lateSyncAfter = lateSyncAfter;
        this.clock = clock;
    }

    public AttendanceMapResponse map(@Nullable LocalDate requestedDate, @Nullable UUID teamId,
                                     @Nullable UUID jobSiteId) {
        Scope scope = accessScope.scopeOf(ScopedPermission.ATTENDANCE_READ).orElse(Scope.SELF);
        if (scope == Scope.SELF) {
            throw ApiException.forbidden();
        }
        LocalDate date = requestedDate != null ? requestedDate
                : LocalDate.now(clock.withZone(ZoneId.of(settings.profile().defaultTimeZone())));
        Map<UUID, EmployeeInfo> inScope = new LinkedHashMap<>();
        for (EmployeeInfo employee : employedOn(date, teamId)) {
            inScope.put(employee.id(), employee);
        }

        // Only employees with a session that day are computed; the day view's figures, due auto-stops applied.
        List<AttendanceMapEntry> items = new ArrayList<>();
        Set<UUID> withSessions = records.sessionsOf(inScope.keySet(), date, date).keySet();
        Map<UUID, IdName> teamsOf = teams.teamsOf(withSessions);
        List<TimesheetCalculator.SessionResult> sessions = new ArrayList<>();
        for (UUID employeeId : withSessions) {
            for (TimesheetCalculator.Day day : timesheets.periodDays(inScope.get(employeeId), date, date)) {
                day.sessions().stream()
                        .filter(result -> jobSiteId == null || jobSiteId.equals(result.session().jobSiteId()))
                        .forEach(sessions::add);
            }
        }
        Set<UUID> eventIds = new HashSet<>();
        Set<UUID> siteIds = new HashSet<>();
        for (TimesheetCalculator.SessionResult result : sessions) {
            SessionView session = result.session();
            eventIds.add(session.id());
            if (stopEventOf(session) != null) {
                eventIds.add(stopEventOf(session));
            }
            if (session.jobSiteId() != null) {
                siteIds.add(session.jobSiteId());
            }
        }
        Map<UUID, RecordedPoint> points = records.recordedPoints(eventIds);
        Map<UUID, JobSiteLocation> sites = assignments.jobSiteLocations(siteIds);
        for (TimesheetCalculator.SessionResult result : sessions) {
            SessionView session = result.session();
            EmployeeInfo employee = inScope.get(session.employeeId());
            JobSiteLocation site = session.jobSiteId() == null ? null : sites.get(session.jobSiteId());
            UUID stopEvent = stopEventOf(session);
            items.add(new AttendanceMapEntry(employee.toRef(), teamsOf.get(employee.id()), session.id(),
                    session.workDate(), state(session), site == null ? null : new IdName(site.id(), site.name()),
                    point(session.startedAt(), session.startLocationStatus(), points.get(session.id())),
                    stopEvent == null ? null : point(session.clockOutAt(), session.stopLocationStatus(),
                            points.get(stopEvent)),
                    result.workedMinutes(), session.needsReview()));
        }
        items.sort(Comparator.comparing((AttendanceMapEntry entry) -> inScope.get(entry.employee().id()).lastName())
                .thenComparing(entry -> inScope.get(entry.employee().id()).firstName())
                .thenComparing(entry -> entry.start().at()));

        List<AttendanceMapJobSite> jobSites = sites.values().stream()
                .sorted(Comparator.comparing(JobSiteLocation::name))
                .map(site -> new AttendanceMapJobSite(site.id(), site.name(), site.project(), site.latitude(),
                        site.longitude(), site.address()))
                .toList();

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("date", date.toString());
        if (teamId != null) {
            details.put("teamId", teamId.toString());
        }
        if (jobSiteId != null) {
            details.put("jobSiteId", jobSiteId.toString());
        }
        details.put("sessions", items.size());
        audit.recordAccess("ATTENDANCE_MAP_VIEWED", "ATTENDANCE_MAP", null, null, details);
        return new AttendanceMapResponse(date, clock.instant(), items, jobSites);
    }

    /** Employees the caller may read the attendance of who were employed on the date (optionally one team). */
    private List<EmployeeInfo> employedOn(LocalDate date, @Nullable UUID teamId) {
        EmployeeFilter visible = accessScope.filterFor(ScopedPermission.ATTENDANCE_READ);
        Set<UUID> only = teamId == null ? null : new HashSet<>(teams.membersOf(List.of(teamId)));
        EmployeeQuery query = new EmployeeQuery(visible, only, null, null, date, date);
        List<EmployeeInfo> result = new ArrayList<>();
        for (int page = 0; ; page++) {
            Page<EmployeeInfo> found = employees.search(query, PageRequest.of(page, BATCH));
            result.addAll(found.getContent());
            if (!found.hasNext()) {
                return result;
            }
        }
    }

    /** The stop event when the session was clocked out (not open, not ended by the system). */
    private static @Nullable UUID stopEventOf(SessionView session) {
        return session.clockOutAt() != null ? session.stopEventId() : null;
    }

    private static AttendanceMapState state(SessionView session) {
        if (session.missingClockOut()) {
            return AttendanceMapState.MISSING_CLOCK_OUT;
        }
        if (session.onBreak()) {
            return AttendanceMapState.ON_BREAK;
        }
        return session.open() ? AttendanceMapState.WORKING : AttendanceMapState.ENDED;
    }

    private AttendanceMapPoint point(@Nullable Instant at, @Nullable LocationStatus sessionStatus,
                                     @Nullable RecordedPoint recorded) {
        if (recorded == null || at == null) {
            throw new IllegalStateException("A recorded start or stop of a session is missing");
        }
        LocationResponse location = recorded.location();
        LocationStatus status = location != null ? location.status()
                : sessionStatus != null ? sessionStatus : LocationStatus.UNAVAILABLE;
        boolean late = Duration.between(recorded.occurredAt(), recorded.receivedAt()).compareTo(lateSyncAfter) > 0;
        return new AttendanceMapPoint(at, status, location == null ? null : location.latitude(),
                location == null ? null : location.longitude(), location == null ? null : location.accuracyMeters(),
                location == null ? null : location.address(), recorded.status(), late);
    }
}
