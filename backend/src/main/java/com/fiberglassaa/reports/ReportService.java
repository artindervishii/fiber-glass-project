package com.fiberglassaa.reports;

import com.fiberglassaa.attendance.AttendanceRecords;
import com.fiberglassaa.attendance.SessionView;
import com.fiberglassaa.attendance.api.LocationResponse;
import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.JobSiteRef;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.leave.LeaveBalanceAdminService;
import com.fiberglassaa.leave.LeaveManagementService;
import com.fiberglassaa.leave.api.LeaveBalanceRow;
import com.fiberglassaa.leave.api.LeaveRequestResponse;
import com.fiberglassaa.organization.AssignmentDirectory;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.TeamDirectory;
import com.fiberglassaa.reports.api.ReportColumn;
import com.fiberglassaa.reports.api.ReportKey;
import com.fiberglassaa.timesheet.TimesheetCalculator;
import com.fiberglassaa.timesheet.TimesheetService;
import com.fiberglassaa.timesheet.TimesheetSummaryFilter;
import com.fiberglassaa.timesheet.TimesheetSummaryService;
import com.fiberglassaa.timesheet.api.SessionFlag;
import com.fiberglassaa.timesheet.api.TimesheetSummaryRow;
import java.io.IOException;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

/**
 * CSV exports for the dashboard. Each export checks the same permission and scope as its list endpoint (TEAM or
 * ALL scope required), records the export in the audit trail, and is then written page by page so large exports
 * never sit in memory. Coordinates appear only for employees whose attendance the caller may read; they are never
 * logged or audited.
 */
@Service
public class ReportService {

    static final int PAGE_SIZE = 100;
    private static final DateTimeFormatter LOCAL_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    /** Writes the rows of one CSV export; runs after the checks, while the response streams. */
    @FunctionalInterface
    interface CsvBody {
        void writeTo(CsvWriter csv) throws IOException;
    }

    record CsvExport(String fileName, CsvBody body) {
    }

    private final AccessScope accessScope;
    private final TimesheetSummaryService summaries;
    private final TimesheetService timesheets;
    private final LeaveManagementService leave;
    private final LeaveBalanceAdminService balances;
    private final AttendanceRecords attendance;
    private final AssignmentDirectory assignments;
    private final TeamDirectory teams;
    private final CompanySettingsService settings;
    private final AuditService audit;

    ReportService(AccessScope accessScope, TimesheetSummaryService summaries, TimesheetService timesheets,
                  LeaveManagementService leave, LeaveBalanceAdminService balances, AttendanceRecords attendance,
                  AssignmentDirectory assignments, TeamDirectory teams, CompanySettingsService settings,
                  AuditService audit) {
        this.accessScope = accessScope;
        this.summaries = summaries;
        this.timesheets = timesheets;
        this.leave = leave;
        this.balances = balances;
        this.attendance = attendance;
        this.assignments = assignments;
        this.teams = teams;
        this.settings = settings;
        this.audit = audit;
    }

    /** The rows of GET /timesheets/summary for the filter, every page. Audited as a CSV export. */
    CsvExport timesheets(TimesheetSummaryFilter filter) {
        PreparedReport report = prepareTimesheets(filter);
        recordExport("timesheets", filter.employeeId(), periodDetails(filter));
        return csv(report, "timesheets_" + filter.from() + "_" + filter.to() + ".csv");
    }

    /** Hours summary rows (timesheets.read team/all, the summary's period limit); checks run now. */
    PreparedReport prepareTimesheets(TimesheetSummaryFilter filter) {
        Page<TimesheetSummaryRow> first = summaries.page(filter, PageRequest.of(0, PAGE_SIZE));
        return new PreparedReport(ReportKey.TIMESHEET_SUMMARY,
                ReportCatalog.baseName(ReportKey.TIMESHEET_SUMMARY, null, filter.from(), filter.to(), null),
                ReportCatalog.TIMESHEET_COLUMNS, first.getTotalElements(), sink -> {
            Page<TimesheetSummaryRow> page = first;
            while (true) {
                for (TimesheetSummaryRow row : page) {
                    if (!sink.wantsMore()) {
                        return;
                    }
                    sink.row(Arrays.asList(row.employee().employeeNumber(), row.employee().displayName(),
                            name(row.team()), filter.from().toString(), filter.to().toString(), row.targetMinutes(),
                            row.workedMinutes(), row.creditedMinutes(), row.breakMinutes(), row.overtimeMinutes(),
                            row.remainingMinutes(), row.missingMinutes(), row.workingDays(), row.workedDays(),
                            row.openIssues(), row.statusDays().missingClockOut(), row.statusDays().correctionPending(),
                            row.statusDays().needsReview(), row.statusDays().incomplete()));
                }
                sink.flush();
                if (!page.hasNext() || !sink.wantsMore()) {
                    return;
                }
                page = summaries.page(filter, page.nextPageable());
            }
        });
    }

    /** Work sessions of the employees the hours summary lists; audited as a CSV export. */
    CsvExport attendance(TimesheetSummaryFilter filter) {
        PreparedReport report = prepareAttendance(filter);
        Map<String, Object> details = periodDetails(filter);
        details.put("locationScope", accessScope.scopeOf(ScopedPermission.ATTENDANCE_READ).map(Scope::name)
                .orElse("NONE"));
        recordExport("attendance", filter.employeeId(), details);
        return csv(report, "attendance_" + filter.from() + "_" + filter.to() + ".csv");
    }

    /**
     * One row per work session of the employees the hours summary lists (timesheets.read team/all), with the
     * figures of the day view. Start and stop locations only where the caller holds attendance.read for the
     * employee, like the day view.
     */
    PreparedReport prepareAttendance(TimesheetSummaryFilter filter) {
        Page<EmployeeInfo> first = summaries.employees(filter, PageRequest.of(0, PAGE_SIZE));
        return new PreparedReport(ReportKey.ATTENDANCE_SESSIONS,
                ReportCatalog.baseName(ReportKey.ATTENDANCE_SESSIONS, null, filter.from(), filter.to(), null),
                ReportCatalog.ATTENDANCE_COLUMNS, null, sink -> {
            Page<EmployeeInfo> page = first;
            while (true) {
                writeSessions(sink, filter, page.getContent());
                sink.flush();
                if (!page.hasNext() || !sink.wantsMore()) {
                    return;
                }
                page = summaries.employees(filter, page.nextPageable());
            }
        });
    }

    /** The rows of GET /leave-requests for the filters (leave.read team/all), every page; audited. */
    CsvExport leave(LeaveExportFilter filter) {
        PreparedReport report = prepareLeave(filter);
        Map<String, Object> details = new LinkedHashMap<>();
        putIfPresent(details, "status", filter.status());
        putIfPresent(details, "type", filter.type());
        putIfPresent(details, "teamId", filter.teamId());
        putIfPresent(details, "from", filter.from());
        putIfPresent(details, "to", filter.to());
        recordExport("leave", filter.employeeId(), details);
        return csv(report, "leave.csv");
    }

    /** Leave request rows with the management list's filters and scope (leave.read team/all). */
    PreparedReport prepareLeave(LeaveExportFilter filter) {
        requireManagementScope(ScopedPermission.LEAVE_READ);
        Pageable firstPage = PageRequest.of(0, PAGE_SIZE, Sort.by("startDate", "submittedAt"));
        PageResponse<LeaveRequestResponse> first = leavePage(filter, firstPage);
        ZoneId zone = ZoneId.of(settings.profile().defaultTimeZone());
        String baseName = ReportCatalog.baseName(ReportKey.LEAVE_REQUESTS, null, filter.from(), filter.to(), null);
        return new PreparedReport(ReportKey.LEAVE_REQUESTS, baseName, ReportCatalog.LEAVE_REQUEST_COLUMNS,
                first.totalItems(), sink -> {
            PageResponse<LeaveRequestResponse> page = first;
            Pageable pageable = firstPage;
            while (true) {
                for (LeaveRequestResponse request : page.items()) {
                    if (!sink.wantsMore()) {
                        return;
                    }
                    sink.row(Arrays.asList(request.requestNumber(), request.employee().employeeNumber(),
                            request.employee().displayName(), request.type().name(), request.status().name(),
                            request.startDate().toString(), request.endDate().toString(), request.workingDays(),
                            request.unpaidDays(), local(request.submittedAt(), zone), local(request.decidedAt(), zone),
                            request.decidedByName(), zone.getId()));
                }
                sink.flush();
                if (page.page() + 1 >= page.totalPages() || !sink.wantsMore()) {
                    return;
                }
                pageable = pageable.next();
                page = leavePage(filter, pageable);
            }
        });
    }

    /** Annual leave balances of the employees in the leave.read team/all scope who are employed in the year. */
    PreparedReport prepareLeaveBalances(int year, @Nullable UUID teamId, @Nullable String search,
                                        @Nullable Boolean active) {
        Pageable firstPage = PageRequest.of(0, PAGE_SIZE);
        PageResponse<LeaveBalanceRow> first = balances.list(year, teamId, search, active, firstPage);
        return new PreparedReport(ReportKey.LEAVE_BALANCES,
                ReportCatalog.baseName(ReportKey.LEAVE_BALANCES, null, null, null, year),
                ReportCatalog.LEAVE_BALANCE_COLUMNS, first.totalItems(), sink -> {
            PageResponse<LeaveBalanceRow> page = first;
            Pageable pageable = firstPage;
            while (true) {
                for (LeaveBalanceRow row : page.items()) {
                    if (!sink.wantsMore()) {
                        return;
                    }
                    sink.row(Arrays.asList(row.employee().employeeNumber(), row.employee().displayName(),
                            name(row.team()), row.year(), row.entitlementDays(), row.carriedOverDays(),
                            row.carryOverExpiresOn() == null ? null : row.carryOverExpiresOn().toString(),
                            row.adjustmentDays(), row.totalDays(), row.usedDays(), row.approvedUpcomingDays(),
                            row.pendingDays(), row.remainingDays()));
                }
                sink.flush();
                if (page.page() + 1 >= page.totalPages() || !sink.wantsMore()) {
                    return;
                }
                pageable = pageable.next();
                page = balances.list(year, teamId, search, active, pageable);
            }
        });
    }

    /** The CSV form of a prepared report: a header of column keys, then the rows. */
    private static CsvExport csv(PreparedReport report, String fileName) {
        return new CsvExport(fileName, csv -> {
            csv.row(report.columns().stream().map(ReportColumn::key).toList());
            report.body().writeTo(csv);
        });
    }

    private void writeSessions(ReportRowSink sink, TimesheetSummaryFilter filter, List<EmployeeInfo> employees)
            throws IOException {
        Map<UUID, List<TimesheetCalculator.SessionResult>> sessions = new LinkedHashMap<>();
        Set<UUID> locationEvents = new HashSet<>();
        Set<UUID> jobSiteIds = new HashSet<>();
        for (EmployeeInfo employee : employees) {
            List<TimesheetCalculator.SessionResult> results = timesheets.periodDays(employee, filter.from(), filter.to())
                    .stream().flatMap(day -> day.sessions().stream()).toList();
            sessions.put(employee.id(), results);
            boolean withLocations = accessScope.can(ScopedPermission.ATTENDANCE_READ, employee.id());
            for (TimesheetCalculator.SessionResult result : results) {
                SessionView session = result.session();
                Optional.ofNullable(session.jobSiteId()).ifPresent(jobSiteIds::add);
                if (withLocations) {
                    locationEvents.add(session.id());
                    Optional.ofNullable(stopEventId(session)).ifPresent(locationEvents::add);
                }
            }
        }
        Map<UUID, LocationResponse> locations = attendance.locations(locationEvents);
        Map<UUID, JobSiteRef> jobSites = assignments.jobSiteRefs(jobSiteIds);
        Map<UUID, IdName> teamsOf = teams.teamsOf(sessions.keySet());
        for (EmployeeInfo employee : employees) {
            ZoneId zone = employee.timeZone();
            for (TimesheetCalculator.SessionResult result : sessions.get(employee.id())) {
                if (!sink.wantsMore()) {
                    return;
                }
                SessionView session = result.session();
                UUID stopEvent = stopEventId(session);
                List<Object> cells = new ArrayList<>(Arrays.asList(employee.employeeNumber(), employee.displayName(),
                        name(teamsOf.get(employee.id())), session.workDate().toString(), zone.getId(),
                        local(session.startedAt(), zone), local(session.clockOutAt(), zone), status(session),
                        result.workedMinutes(), result.breakMinutes(),
                        session.jobSiteId() == null ? null : jobSiteName(jobSites.get(session.jobSiteId())),
                        result.flags().stream().map(SessionFlag::name).collect(Collectors.joining(","))));
                cells.addAll(locationCells(locations.get(session.id())));
                cells.addAll(locationCells(stopEvent == null ? null : locations.get(stopEvent)));
                sink.row(cells);
            }
        }
    }

    private PageResponse<LeaveRequestResponse> leavePage(LeaveExportFilter filter, Pageable pageable) {
        return leave.list(filter.status(), filter.type(), filter.employeeId(), filter.teamId(), filter.from(),
                filter.to(), pageable);
    }

    private void requireManagementScope(ScopedPermission permission) {
        if (accessScope.scopeOf(permission).orElse(Scope.SELF) == Scope.SELF) {
            throw ApiException.forbidden();
        }
    }

    private void recordExport(String report, @Nullable UUID employeeId, Map<String, Object> details) {
        Map<String, Object> all = new LinkedHashMap<>();
        all.put("report", report);
        all.putAll(details);
        audit.recordAccess("REPORT_EXPORTED", "REPORT", null, employeeId, all);
    }

    private static Map<String, Object> periodDetails(TimesheetSummaryFilter filter) {
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("from", filter.from().toString());
        details.put("to", filter.to().toString());
        putIfPresent(details, "teamId", filter.teamId());
        putIfPresent(details, "active", filter.active());
        putIfPresent(details, "search", filter.search() == null || filter.search().isBlank() ? null : true);
        return details;
    }

    private static void putIfPresent(Map<String, Object> details, String key, @Nullable Object value) {
        if (value != null) {
            details.put(key, value.toString());
        }
    }

    /** The stop event carries the clock-out location; a system stop has none worth showing. */
    private static @Nullable UUID stopEventId(SessionView session) {
        return session.clockOutAt() != null ? session.stopEventId() : null;
    }

    private static String status(SessionView session) {
        if (session.missingClockOut()) {
            return "MISSING_CLOCK_OUT";
        }
        return session.open() ? "IN_PROGRESS" : "COMPLETE";
    }

    private static List<Object> locationCells(@Nullable LocationResponse location) {
        if (location == null) {
            return Arrays.asList(null, null, null, null, null);
        }
        return Arrays.asList(location.status().name(), location.latitude(), location.longitude(),
                location.accuracyMeters(), location.address());
    }

    private static @Nullable String jobSiteName(@Nullable JobSiteRef jobSite) {
        return jobSite == null ? null : jobSite.name();
    }

    private static @Nullable String name(@Nullable IdName ref) {
        return ref == null ? null : ref.name();
    }

    private static @Nullable String local(@Nullable Instant instant, ZoneId zone) {
        return instant == null ? null : LOCAL_TIME.format(instant.atZone(zone));
    }
}
