package com.fiberglassaa.timesheet;

import com.fiberglassaa.attendance.AttendanceMaintenance;
import com.fiberglassaa.attendance.AttendanceRecords;
import com.fiberglassaa.attendance.SessionView;
import com.fiberglassaa.attendance.api.LocationResponse;
import com.fiberglassaa.attendance.api.WeekDaySummary;
import com.fiberglassaa.attendance.api.WeekSummary;
import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.JobSiteRef;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.corrections.CorrectionQueries;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.leave.LeaveCalendarService;
import com.fiberglassaa.organization.AssignmentDirectory;
import com.fiberglassaa.organization.AttendancePolicy;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.TeamDirectory;
import com.fiberglassaa.scheduling.DayOff;
import com.fiberglassaa.scheduling.DayOffReason;
import com.fiberglassaa.scheduling.WorkCalendar;
import com.fiberglassaa.scheduling.WorkCalendarService;
import com.fiberglassaa.timesheet.api.CorrectionRef;
import com.fiberglassaa.timesheet.api.LeaveInfo;
import com.fiberglassaa.timesheet.api.TimesheetDayResponse;
import com.fiberglassaa.timesheet.api.TimesheetDaySummary;
import com.fiberglassaa.timesheet.api.TimesheetMonthResponse;
import com.fiberglassaa.timesheet.api.TimesheetWeekResponse;
import com.fiberglassaa.timesheet.api.TimesheetWeekTotal;
import com.fiberglassaa.timesheet.api.WorkSessionResponse;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.IsoFields;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Authoritative working hours for the app and the dashboard. Others' timesheets need timesheets.read.team/all;
 * locations in a day need attendance.read for that employee, and viewing them is audited.
 */
@Service
@Transactional(readOnly = true)
public class TimesheetService {

    private final AccessScope accessScope;
    private final CurrentUserProvider currentUser;
    private final EmployeeDirectory employees;
    private final WorkCalendarService workCalendar;
    private final AttendanceRecords records;
    private final AttendanceMaintenance maintenance;
    private final LeaveCalendarService leaveCalendar;
    private final CorrectionQueries corrections;
    private final CompanySettingsService settings;
    private final TeamDirectory teams;
    private final AssignmentDirectory assignments;
    private final AuditService audit;
    private final Clock clock;

    TimesheetService(AccessScope accessScope, CurrentUserProvider currentUser, EmployeeDirectory employees,
                     WorkCalendarService workCalendar, AttendanceRecords records, AttendanceMaintenance maintenance,
                     LeaveCalendarService leaveCalendar,
                     CorrectionQueries corrections, CompanySettingsService settings, TeamDirectory teams,
                     AssignmentDirectory assignments, AuditService audit, Clock clock) {
        this.accessScope = accessScope;
        this.currentUser = currentUser;
        this.employees = employees;
        this.workCalendar = workCalendar;
        this.records = records;
        this.maintenance = maintenance;
        this.leaveCalendar = leaveCalendar;
        this.corrections = corrections;
        this.settings = settings;
        this.teams = teams;
        this.assignments = assignments;
        this.audit = audit;
        this.clock = clock;
    }

    public TimesheetWeekResponse myWeek(LocalDate date) {
        return week(self(), date);
    }

    public TimesheetMonthResponse myMonth(String month) {
        return month(self(), YearMonth.parse(month));
    }

    public TimesheetDayResponse myDay(LocalDate date) {
        return day(self(), date, true);
    }

    public TimesheetWeekResponse employeeWeek(UUID employeeId, LocalDate date) {
        return week(other(employeeId), date);
    }

    public TimesheetMonthResponse employeeMonth(UUID employeeId, String month) {
        return month(other(employeeId), YearMonth.parse(month));
    }

    public TimesheetDayResponse employeeDay(UUID employeeId, LocalDate date) {
        EmployeeInfo employee = other(employeeId);
        boolean withLocations = accessScope.can(ScopedPermission.ATTENDANCE_READ, employeeId);
        UUID caller = currentUser.current().employeeId();
        if (withLocations && !employeeId.equals(caller)) {
            audit.recordAccess("TIMESHEET_DAY_VIEWED", "EMPLOYEE", employeeId, employeeId,
                    Map.of("date", date.toString(), "locations", true));
        }
        return day(employee, date, withLocations);
    }

    /** Totals and checks of one employee's period, computed exactly like the day, week and month views. */
    public record PeriodSummary(TimesheetCalculator.Totals totals, TimesheetCalculator.PeriodChecks checks) {
    }

    /**
     * Period figures for many employees (dashboard lists, exports), keyed by employee ID. Applies due
     * auto-stops first, like the single-employee views. The caller checked access for every employee.
     *
     * <p>Runs outside the caller's transaction: a session the caller (or the open-session check here) already
     * loaded would otherwise be read back in its state from before its auto-stop.
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public Map<UUID, PeriodSummary> periodSummaries(Collection<EmployeeInfo> employees, LocalDate from, LocalDate to) {
        List<UUID> ids = employees.stream().map(EmployeeInfo::id).toList();
        records.openSessionsOf(ids).keySet().forEach(maintenance::refreshIfDue);
        Map<UUID, PeriodSummary> result = new LinkedHashMap<>();
        for (EmployeeInfo employee : employees) {
            List<TimesheetCalculator.Day> days = compute(employee, from, to);
            result.put(employee.id(), new PeriodSummary(TimesheetCalculator.totals(days),
                    TimesheetCalculator.checks(days, employee.today(clock))));
        }
        return result;
    }

    /** One employee's ISO week: the days as the week view shows them, its totals and its checks. */
    public record WeekView(List<TimesheetDaySummary> days, TimesheetCalculator.Totals totals,
                           TimesheetCalculator.PeriodChecks checks) {

        public WeekView {
            days = List.copyOf(days);
        }
    }

    /**
     * The ISO week starting {@code monday} for many employees (weekly hours review), keyed by employee ID and
     * computed exactly like the week view. Applies due auto-stops first, outside the caller's transaction like
     * {@link #periodSummaries}. The caller checked access for every employee.
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public Map<UUID, WeekView> weekViews(Collection<EmployeeInfo> employees, LocalDate monday) {
        List<UUID> ids = employees.stream().map(EmployeeInfo::id).toList();
        records.openSessionsOf(ids).keySet().forEach(maintenance::refreshIfDue);
        Map<UUID, WeekView> result = new LinkedHashMap<>();
        for (EmployeeInfo employee : employees) {
            List<TimesheetCalculator.Day> days = compute(employee, monday, monday.plusDays(6));
            result.put(employee.id(), new WeekView(days.stream().map(TimesheetService::summary).toList(),
                    TimesheetCalculator.totals(days), TimesheetCalculator.checks(days, employee.today(clock))));
        }
        return result;
    }

    /**
     * The employee's days with their sessions, worked minutes and flags exactly as the day view computes them
     * (exports). Applies a due auto-stop first, outside the caller's transaction like {@link #periodSummaries}.
     * The caller checked access; locations are not part of it.
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public List<TimesheetCalculator.Day> periodDays(EmployeeInfo employee, LocalDate from, LocalDate to) {
        maintenance.refreshIfDue(employee.id());
        return compute(employee, from, to);
    }

    /** The Home week strip for the ISO week containing {@code date}. The caller checked access. */
    public WeekSummary weekSummary(EmployeeInfo employee, LocalDate date) {
        LocalDate monday = date.with(DayOfWeek.MONDAY);
        List<TimesheetCalculator.Day> days = compute(employee, monday, monday.plusDays(6));
        TimesheetCalculator.Totals totals = TimesheetCalculator.totals(days);
        return new WeekSummary(monday.get(IsoFields.WEEK_BASED_YEAR), monday.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR),
                totals.workedMinutes(), totals.creditedMinutes(), totals.targetMinutes(),
                days.stream().map(d -> new WeekDaySummary(d.date(), d.kind(), d.workedMinutes(), d.creditedMinutes()))
                        .toList());
    }

    private TimesheetWeekResponse week(EmployeeInfo employee, LocalDate date) {
        LocalDate monday = date.with(DayOfWeek.MONDAY);
        LocalDate sunday = monday.plusDays(6);
        List<TimesheetCalculator.Day> days = compute(employee, monday, sunday);
        TimesheetCalculator.Totals totals = TimesheetCalculator.totals(days);
        return new TimesheetWeekResponse(employee.id(), monday.get(IsoFields.WEEK_BASED_YEAR),
                monday.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR), monday, sunday, totals.targetMinutes(),
                totals.workedMinutes(), totals.creditedMinutes(), totals.breakMinutes(), totals.overtimeMinutes(),
                totals.remainingMinutes(), totals.workingDays(), totals.workedDays(),
                days.stream().map(TimesheetService::summary).toList());
    }

    private TimesheetMonthResponse month(EmployeeInfo employee, YearMonth month) {
        LocalDate start = month.atDay(1);
        LocalDate end = month.atEndOfMonth();
        List<TimesheetCalculator.Day> days = compute(employee, start, end);
        TimesheetCalculator.Totals totals = TimesheetCalculator.totals(days);
        List<TimesheetWeekTotal> weeks = new ArrayList<>();
        for (LocalDate monday = start.with(DayOfWeek.MONDAY); !monday.isAfter(end); monday = monday.plusWeeks(1)) {
            LocalDate weekStart = monday;
            LocalDate weekEnd = monday.plusDays(6);
            List<TimesheetCalculator.Day> inMonth = days.stream()
                    .filter(d -> !d.date().isBefore(weekStart) && !d.date().isAfter(weekEnd))
                    .toList();
            TimesheetCalculator.Totals weekTotals = TimesheetCalculator.totals(inMonth);
            weeks.add(new TimesheetWeekTotal(monday.get(IsoFields.WEEK_BASED_YEAR),
                    monday.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR), weekStart, weekEnd, weekTotals.workedMinutes(),
                    weekTotals.creditedMinutes(), weekTotals.targetMinutes()));
        }
        return new TimesheetMonthResponse(employee.id(), month.toString(), start, end, totals.targetMinutes(),
                totals.workedMinutes(), totals.creditedMinutes(), totals.breakMinutes(), totals.overtimeMinutes(),
                totals.remainingMinutes(), totals.workingDays(), totals.workedDays(), weeks,
                days.stream().map(TimesheetService::summary).toList());
    }

    private TimesheetDayResponse day(EmployeeInfo employee, LocalDate date, boolean withLocations) {
        TimesheetCalculator.Day day = compute(employee, date, date).getFirst();
        List<SessionView> sessions = day.sessions().stream().map(TimesheetCalculator.SessionResult::session).toList();

        Set<UUID> jobSiteIds = new HashSet<>();
        Set<UUID> locationEventIds = new HashSet<>();
        for (SessionView session : sessions) {
            if (session.jobSiteId() != null) {
                jobSiteIds.add(session.jobSiteId());
            }
            locationEventIds.add(session.id());
            if (session.clockOutAt() != null && session.stopEventId() != null) {
                locationEventIds.add(session.stopEventId());
            }
        }
        Map<UUID, JobSiteRef> jobSites = assignments.jobSiteRefs(jobSiteIds);
        Map<UUID, LocationResponse> locations = withLocations ? records.locations(locationEventIds) : Map.of();

        List<WorkSessionResponse> sessionResponses = day.sessions().stream().map(result -> {
            SessionView session = result.session();
            UUID stopEventId = session.clockOutAt() != null ? session.stopEventId() : null;
            return new WorkSessionResponse(session.id(), session.startedAt(), session.clockOutAt(),
                    session.jobSiteId() == null ? null : jobSites.get(session.jobSiteId()),
                    locations.get(session.id()), stopEventId == null ? null : locations.get(stopEventId),
                    session.breaks(), result.workedMinutes(), result.breakMinutes(), result.flags());
        }).toList();

        List<CorrectionRef> correctionRefs = corrections.forDays(employee.id(), date, date).stream()
                .map(c -> new CorrectionRef(c.id(), c.type(), c.status()))
                .toList();

        return new TimesheetDayResponse(employee.id(), date, employee.timeZone().getId(), day.dayType(), day.kind(),
                day.holidayName(), leaveInfo(day.leave()), day.targetMinutes(), day.workedMinutes(),
                day.creditedMinutes(), day.breakMinutes(), day.overtimeMinutes(), sessionResponses, correctionRefs,
                suggestedEndAt(employee, date, day), day.statuses());
    }

    /** For a missing clock-out: the most common clock-out of the crew at the same job site that day. */
    private @Nullable Instant suggestedEndAt(EmployeeInfo employee, LocalDate date, TimesheetCalculator.Day day) {
        if (!day.hasMissingClockOut()) {
            return null;
        }
        UUID jobSiteId = day.sessions().stream()
                .map(TimesheetCalculator.SessionResult::session)
                .filter(SessionView::missingClockOut)
                .map(SessionView::jobSiteId)
                .filter(Objects::nonNull)
                .findFirst()
                .orElse(null);
        if (jobSiteId == null) {
            return null;
        }
        return TimesheetCalculator.mostCommonClockOut(records.clockOuts(teams.teamMatesOf(employee.id()), jobSiteId,
                date));
    }

    /**
     * Days of the range for the employee, with employment dates, holidays, leave and pending corrections.
     * Computed over the whole ISO weeks around the range, so a day shows the same values (weekly overtime
     * included) in the day, week and month views.
     */
    List<TimesheetCalculator.Day> compute(EmployeeInfo employee, LocalDate first, LocalDate last) {
        LocalDate from = first.with(DayOfWeek.MONDAY);
        LocalDate to = last.with(DayOfWeek.SUNDAY);
        WorkCalendar calendar = workCalendar.calendarOf(employee.id(), from, to);
        Map<LocalDate, Integer> targets = new LinkedHashMap<>(calendar.targetMinutes(from, to));
        targets.replaceAll((date, minutes) -> employed(employee, date) ? minutes : 0);
        Map<LocalDate, String> holidays = new HashMap<>();
        for (DayOff dayOff : calendar.workingDays(from, to).daysOff()) {
            if (dayOff.reason() == DayOffReason.HOLIDAY && dayOff.holidayName() != null) {
                holidays.put(dayOff.date(), dayOff.holidayName());
            }
        }
        TimesheetCalculator.Input input = new TimesheetCalculator.Input(employee.timeZone(), employee.today(clock),
                clock.instant(), from, to, targets, holidays, records.sessions(employee.id(), from, to),
                leaveDays(employee.id(), from, to), corrections.pendingDates(employee.id(), from, to),
                TimesheetCalculator.Rules.of(policy()));
        return TimesheetCalculator.days(input).stream()
                .filter(day -> !day.date().isBefore(first) && !day.date().isAfter(last))
                .toList();
    }

    private List<LeaveEntry> leaveDays(UUID employeeId, LocalDate from, LocalDate to) {
        return leaveCalendar.leaveDays(employeeId, from, to).stream()
                .map(day -> new LeaveEntry(day.date(), day.type(), day.status(), day.paid()))
                .toList();
    }

    private static boolean employed(EmployeeInfo employee, LocalDate date) {
        return (employee.hiredOn() == null || !date.isBefore(employee.hiredOn()))
                && (employee.leftOn() == null || !date.isAfter(employee.leftOn()));
    }

    private AttendancePolicy policy() {
        return settings.attendancePolicy();
    }

    private EmployeeInfo self() {
        UUID me = accessScope.currentEmployeeId();
        accessScope.require(ScopedPermission.TIMESHEETS_READ, me);
        maintenance.refreshIfDue(me);
        return employees.get(me);
    }

    private EmployeeInfo other(UUID employeeId) {
        accessScope.require(ScopedPermission.TIMESHEETS_READ, employeeId);
        maintenance.refreshIfDue(employeeId);
        return employees.get(employeeId);
    }

    private static TimesheetDaySummary summary(TimesheetCalculator.Day day) {
        return new TimesheetDaySummary(day.date(), day.dayType(), day.kind(), day.holidayName(), leaveInfo(day.leave()),
                day.firstStartAt(), day.lastEndAt(), day.inProgress(), day.workedMinutes(), day.creditedMinutes(),
                day.breakMinutes(), day.targetMinutes(), day.statuses());
    }

    private static @Nullable LeaveInfo leaveInfo(@Nullable LeaveEntry leave) {
        return leave == null ? null : new LeaveInfo(leave.type(), leave.status());
    }
}
