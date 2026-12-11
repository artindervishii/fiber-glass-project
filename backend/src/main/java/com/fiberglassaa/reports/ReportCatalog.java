package com.fiberglassaa.reports;

import static com.fiberglassaa.reports.api.ReportColumnType.BOOLEAN;
import static com.fiberglassaa.reports.api.ReportColumnType.DATE;
import static com.fiberglassaa.reports.api.ReportColumnType.DATETIME;
import static com.fiberglassaa.reports.api.ReportColumnType.DAYS;
import static com.fiberglassaa.reports.api.ReportColumnType.MINUTES;
import static com.fiberglassaa.reports.api.ReportColumnType.NUMBER;
import static com.fiberglassaa.reports.api.ReportColumnType.TEXT;

import com.fiberglassaa.attendance.api.LocationStatus;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import com.fiberglassaa.reports.api.ReportApproval;
import com.fiberglassaa.reports.api.ReportCategory;
import com.fiberglassaa.reports.api.ReportColumn;
import com.fiberglassaa.reports.api.ReportColumnType;
import com.fiberglassaa.reports.api.ReportDefinitionResponse;
import com.fiberglassaa.reports.api.ReportFormat;
import com.fiberglassaa.reports.api.ReportKey;
import com.fiberglassaa.reports.api.ReportParameterDefinition;
import com.fiberglassaa.reports.api.ReportParameterType;
import com.fiberglassaa.timesheet.TimesheetSummaryService;
import com.fiberglassaa.timesheet.api.DayStatus;
import com.fiberglassaa.timesheet.api.DayType;
import com.fiberglassaa.timesheet.api.SessionFlag;
import com.fiberglassaa.weekreview.api.WeekReviewStatus;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.IsoFields;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;
import org.jspecify.annotations.Nullable;

/**
 * The reports of the catalog: columns (in file order), filters, which columns hold codes and the English names of
 * files ({@link ReportText} turns them into the file's language).
 */
final class ReportCatalog {

    static final int PREVIEW_ROW_LIMIT = 50;

    static final List<ReportColumn> TIMESHEET_COLUMNS = columns(
            "employeeNumber", TEXT, "employeeName", TEXT, "team", TEXT, "from", DATE, "to", DATE,
            "targetMinutes", MINUTES, "workedMinutes", MINUTES, "creditedMinutes", MINUTES, "breakMinutes", MINUTES,
            "overtimeMinutes", MINUTES, "remainingMinutes", MINUTES, "missingMinutes", MINUTES, "workingDays", DAYS,
            "workedDays", DAYS, "openIssueDays", DAYS, "missingClockOutDays", DAYS, "correctionPendingDays", DAYS,
            "needsReviewDays", DAYS, "incompleteDays", DAYS);

    static final List<ReportColumn> ATTENDANCE_COLUMNS = columns(
            "employeeNumber", TEXT, "employeeName", TEXT, "team", TEXT, "workDate", DATE, "timeZone", TEXT,
            "startedAt", DATETIME, "endedAt", DATETIME, "status", TEXT, "workedMinutes", MINUTES,
            "breakMinutes", MINUTES, "jobSite", TEXT, "flags", TEXT, "startLocationStatus", TEXT,
            "startLatitude", NUMBER, "startLongitude", NUMBER, "startAccuracyMeters", NUMBER, "startAddress", TEXT,
            "stopLocationStatus", TEXT, "stopLatitude", NUMBER, "stopLongitude", NUMBER, "stopAccuracyMeters", NUMBER,
            "stopAddress", TEXT);

    static final List<ReportColumn> LEAVE_REQUEST_COLUMNS = columns(
            "requestNumber", TEXT, "employeeNumber", TEXT, "employeeName", TEXT, "type", TEXT, "status", TEXT,
            "startDate", DATE, "endDate", DATE, "workingDays", DAYS, "unpaidDays", DAYS, "submittedAt", DATETIME,
            "decidedAt", DATETIME, "decidedBy", TEXT, "timeZone", TEXT);

    static final List<ReportColumn> LEAVE_BALANCE_COLUMNS = columns(
            "employeeNumber", TEXT, "employeeName", TEXT, "team", TEXT, "year", NUMBER, "entitlementDays", DAYS,
            "carriedOverDays", DAYS, "carryOverExpiresOn", DATE, "adjustmentDays", DAYS, "totalDays", DAYS,
            "usedDays", DAYS, "approvedUpcomingDays", DAYS, "pendingDays", DAYS, "remainingDays", DAYS);

    static final List<ReportColumn> WORKING_HOURS_COLUMNS = columns(
            "employeeNumber", TEXT, "employeeName", TEXT, "team", TEXT, "date", DATE, "week", TEXT, "dayType", TEXT,
            "timeZone", TEXT, "firstStartAt", DATETIME, "lastEndAt", DATETIME, "targetMinutes", MINUTES,
            "workedMinutes", MINUTES, "creditedMinutes", MINUTES, "breakMinutes", MINUTES, "overtimeMinutes", MINUTES,
            "leaveType", TEXT, "statuses", TEXT);

    static final List<ReportColumn> OVERTIME_COLUMNS = columns(
            "employeeNumber", TEXT, "employeeName", TEXT, "team", TEXT, "week", TEXT, "from", DATE, "to", DATE,
            "targetMinutes", MINUTES, "workedMinutes", MINUTES, "creditedMinutes", MINUTES, "overtimeMinutes", MINUTES);

    static final List<ReportColumn> BREAK_COLUMNS = columns(
            "employeeNumber", TEXT, "employeeName", TEXT, "team", TEXT, "date", DATE, "workedMinutes", MINUTES,
            "breakMinutes", MINUTES, "restMinutes", MINUTES, "requiredBreakMinutes", MINUTES,
            "breakShortfallMinutes", MINUTES, "breakTooShort", BOOLEAN);

    static final List<ReportColumn> MONTHLY_TIMESHEET_COLUMNS = columns(
            "employeeNumber", TEXT, "employeeName", TEXT, "team", TEXT, "date", DATE, "dayType", TEXT,
            "timeZone", TEXT, "start", DATETIME, "end", DATETIME, "breakMinutes", MINUTES, "workedMinutes", MINUTES,
            "targetMinutes", MINUTES, "creditedMinutes", MINUTES, "overtimeMinutes", MINUTES, "projects", TEXT,
            "leaveType", TEXT, "approvalStatus", TEXT);

    static final List<ReportColumn> ABSENCE_COLUMNS = columns(
            "employeeNumber", TEXT, "employeeName", TEXT, "team", TEXT, "date", DATE, "absence", TEXT,
            "leaveStatus", TEXT, "targetMinutes", MINUTES, "creditedMinutes", MINUTES);

    static final List<ReportColumn> TEAM_HOURS_COLUMNS = columns(
            "team", TEXT, "employees", NUMBER, "from", DATE, "to", DATE, "targetMinutes", MINUTES,
            "workedMinutes", MINUTES, "creditedMinutes", MINUTES, "breakMinutes", MINUTES, "overtimeMinutes", MINUTES,
            "missingMinutes", MINUTES, "workedDays", DAYS);

    static final List<ReportColumn> PROJECT_HOURS_COLUMNS = columns(
            "projectCode", TEXT, "project", TEXT, "jobSite", TEXT, "employeeNumber", TEXT, "employeeName", TEXT,
            "team", TEXT, "from", DATE, "to", DATE, "sessions", NUMBER, "workedDays", DAYS, "workedMinutes", MINUTES,
            "breakMinutes", MINUTES);

    static final List<ReportColumn> PAYROLL_COLUMNS = columns(
            "employeeNumber", TEXT, "employeeName", TEXT, "team", TEXT, "from", DATE, "to", DATE,
            "targetMinutes", MINUTES, "workedMinutes", MINUTES, "creditedMinutes", MINUTES, "overtimeMinutes", MINUTES,
            "annualLeaveDays", DAYS, "sickDays", DAYS, "unpaidLeaveDays", DAYS, "otherLeaveDays", DAYS,
            "holidays", DAYS, "excludedDays", DAYS, "approvedWeeks", NUMBER, "weeks", NUMBER, "approvalStatus", TEXT);

    private static final List<ReportFormat> FORMATS = List.of(ReportFormat.CSV, ReportFormat.XLSX, ReportFormat.PDF);

    /**
     * Columns whose cells hold codes, by the group of words that names them (the same groups as the dashboard's
     * preview): day types, week approvals, day and session marks, session and leave statuses, leave types, absences
     * and location states.
     */
    private static final Map<String, String> VALUE_GROUPS = Map.ofEntries(
            Map.entry("dayType", "dayType"), Map.entry("approvalStatus", "approval"), Map.entry("statuses", "marks"),
            Map.entry("flags", "marks"), Map.entry("status", "status"), Map.entry("leaveStatus", "status"),
            Map.entry("type", "leaveType"), Map.entry("leaveType", "leaveType"), Map.entry("absence", "absence"),
            Map.entry("startLocationStatus", "location"), Map.entry("stopLocationStatus", "location"));

    /** Columns whose cells hold a comma-separated list of codes. */
    private static final Set<String> LIST_COLUMNS = Set.of("statuses", "flags");

    /** Every code a value group names: enum names, and the words the reports write for derived states. */
    private static final Map<String, List<String>> GROUP_CODES = Map.of(
            "dayType", names(DayType.values()),
            "approval", concat(names(WeekReviewStatus.values()), List.of("PARTLY_APPROVED", "NOT_APPROVED")),
            "marks", concat(names(DayStatus.values()), names(SessionFlag.values())),
            "status", concat(List.of("COMPLETE", "IN_PROGRESS", "MISSING_CLOCK_OUT"),
                    names(LeaveRequestStatus.values())),
            "leaveType", names(LeaveType.values()),
            "absence", concat(names(LeaveType.values()), List.of("NO_RECORD")),
            "location", names(LocationStatus.values()));

    private ReportCatalog() {
    }

    static ReportCategory category(ReportKey key) {
        return switch (key) {
            case TIMESHEET_SUMMARY, WORKING_HOURS, OVERTIME, MONTHLY_TIMESHEETS, TEAM_HOURS, PROJECT_HOURS ->
                    ReportCategory.HOURS;
            case ATTENDANCE_SESSIONS, BREAK_DURATIONS -> ReportCategory.ATTENDANCE;
            case LEAVE_REQUESTS, LEAVE_BALANCES, ABSENCES -> ReportCategory.LEAVE;
            case PAYROLL_PREPARATION -> ReportCategory.PAYROLL;
        };
    }

    static List<ReportColumn> columns(ReportKey key) {
        return switch (key) {
            case TIMESHEET_SUMMARY -> TIMESHEET_COLUMNS;
            case ATTENDANCE_SESSIONS -> ATTENDANCE_COLUMNS;
            case LEAVE_REQUESTS -> LEAVE_REQUEST_COLUMNS;
            case LEAVE_BALANCES -> LEAVE_BALANCE_COLUMNS;
            case WORKING_HOURS -> WORKING_HOURS_COLUMNS;
            case OVERTIME -> OVERTIME_COLUMNS;
            case BREAK_DURATIONS -> BREAK_COLUMNS;
            case MONTHLY_TIMESHEETS -> MONTHLY_TIMESHEET_COLUMNS;
            case ABSENCES -> ABSENCE_COLUMNS;
            case TEAM_HOURS -> TEAM_HOURS_COLUMNS;
            case PROJECT_HOURS -> PROJECT_HOURS_COLUMNS;
            case PAYROLL_PREPARATION -> PAYROLL_COLUMNS;
        };
    }

    /** Reports over a from–to period checked like the hours summary (at most its period limit). */
    static boolean period(ReportKey key) {
        return key != ReportKey.LEAVE_REQUESTS && key != ReportKey.LEAVE_BALANCES;
    }

    static ReportDefinitionResponse definition(ReportKey key, @Nullable Instant lastExportedAt) {
        boolean period = period(key);
        return new ReportDefinitionResponse(key, category(key), FORMATS, parameters(key), columns(key),
                period ? TimesheetSummaryService.MAX_PERIOD_DAYS : null, PREVIEW_ROW_LIMIT, lastExportedAt);
    }

    /** The group of words for the codes a column holds, or null for columns of figures, dates or data. */
    static @Nullable String valueGroup(String columnKey) {
        return VALUE_GROUPS.get(columnKey);
    }

    static boolean listColumn(String columnKey) {
        return LIST_COLUMNS.contains(columnKey);
    }

    /** The codes of a value group (see {@link #valueGroup}). */
    static List<String> codes(String group) {
        return GROUP_CODES.getOrDefault(group, List.of());
    }

    private static List<String> concat(List<String> first, List<String> second) {
        return Stream.concat(first.stream(), second.stream()).distinct().toList();
    }

    /**
     * Reports that are one document per employee ("One timesheet per employee"): XLSX files get a sheet per
     * employee, PDF files A4 portrait pages per employee that end with signature lines.
     */
    static boolean documentPerEmployee(ReportKey key) {
        return key == ReportKey.MONTHLY_TIMESHEETS;
    }

    /** The report's part of English file names, e.g. {@code monthly-timesheets}. */
    static String slug(ReportKey key) {
        return switch (key) {
            case TIMESHEET_SUMMARY -> "timesheets";
            case ATTENDANCE_SESSIONS -> "attendance";
            case LEAVE_REQUESTS -> "leave-requests";
            case LEAVE_BALANCES -> "leave-balances";
            case WORKING_HOURS -> "working-hours";
            case OVERTIME -> "overtime";
            case BREAK_DURATIONS -> "break-durations";
            case MONTHLY_TIMESHEETS -> "monthly-timesheets";
            case ABSENCES -> "absences";
            case TEAM_HOURS -> "team-hours";
            case PROJECT_HOURS -> "project-hours";
            case PAYROLL_PREPARATION -> "payroll-preparation";
        };
    }

    /**
     * The file name of a run without prefix and extension: the slug, a qualifier (e.g. the project code) and the
     * period, written as short as it is: {@code 2026-11-24} (one day), {@code 2026-W48} (an ISO week), {@code 2026-11}
     * (a calendar month), {@code 2026} (a year), else {@code 2026-11-03_2026-11-20}.
     */
    static String baseName(ReportKey key, @Nullable String qualifier, @Nullable LocalDate from, @Nullable LocalDate to,
                           @Nullable Integer year) {
        StringBuilder name = new StringBuilder(slug(key));
        if (qualifier != null && !qualifier.isBlank()) {
            name.append('_').append(qualifier.strip().replaceAll("[^A-Za-z0-9-]+", "-"));
        }
        if (from != null && to != null) {
            name.append('_').append(period(from, to));
        } else if (year != null) {
            name.append('_').append(year);
        }
        return name.toString();
    }

    private static String period(LocalDate from, LocalDate to) {
        if (from.equals(to)) {
            return from.toString();
        }
        if (from.getDayOfWeek() == DayOfWeek.MONDAY && to.equals(from.plusDays(6))) {
            return week(from);
        }
        if (from.getDayOfMonth() == 1 && to.equals(from.with(TemporalAdjusters.lastDayOfMonth()))) {
            return YearMonth.from(from).toString();
        }
        if (from.getDayOfYear() == 1 && to.equals(from.with(TemporalAdjusters.lastDayOfYear()))) {
            return String.valueOf(from.getYear());
        }
        return from + "_" + to;
    }

    /** ISO week of a date, e.g. {@code 2026-W47}. */
    static String week(LocalDate date) {
        return String.format(Locale.ROOT, "%d-W%02d", date.get(IsoFields.WEEK_BASED_YEAR),
                date.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR));
    }

    /**
     * A column key in English words ("workedMinutes" → "Worked minutes"): the headers of other modules' tables
     * ({@link FileWords#table}); catalog reports take theirs from {@link ReportText#header}.
     */
    static String label(ReportColumn column) {
        String key = column.key();
        StringBuilder label = new StringBuilder();
        for (int i = 0; i < key.length(); i++) {
            char c = key.charAt(i);
            if (i == 0) {
                label.append(Character.toUpperCase(c));
            } else if (Character.isUpperCase(c)) {
                label.append(' ').append(Character.toLowerCase(c));
            } else {
                label.append(c);
            }
        }
        return label.toString();
    }

    private static List<ReportParameterDefinition> parameters(ReportKey key) {
        return switch (key) {
            case TIMESHEET_SUMMARY, ATTENDANCE_SESSIONS, WORKING_HOURS, OVERTIME, BREAK_DURATIONS, ABSENCES,
                 TEAM_HOURS -> periodParameters();
            case PROJECT_HOURS -> with(periodParameters(), parameter("projectId", ReportParameterType.PROJECT, false));
            case MONTHLY_TIMESHEETS, PAYROLL_PREPARATION -> with(periodParameters(),
                    new ReportParameterDefinition("approval", ReportParameterType.ENUM, false,
                            names(ReportApproval.values()), ReportApproval.APPROVED_ONLY.name()));
            case LEAVE_REQUESTS -> List.of(
                    parameter("from", ReportParameterType.DATE, false),
                    parameter("to", ReportParameterType.DATE, false),
                    parameter("teamId", ReportParameterType.TEAM, false),
                    parameter("employeeId", ReportParameterType.EMPLOYEE, false),
                    new ReportParameterDefinition("leaveStatus", ReportParameterType.ENUM, false,
                            names(LeaveRequestStatus.values()), null),
                    new ReportParameterDefinition("leaveType", ReportParameterType.ENUM, false,
                            names(LeaveType.values()), null));
            case LEAVE_BALANCES -> List.of(
                    parameter("year", ReportParameterType.YEAR, true),
                    parameter("teamId", ReportParameterType.TEAM, false),
                    parameter("search", ReportParameterType.TEXT, false),
                    parameter("active", ReportParameterType.BOOLEAN, false));
        };
    }

    private static List<ReportParameterDefinition> periodParameters() {
        return List.of(
                parameter("from", ReportParameterType.DATE, true),
                parameter("to", ReportParameterType.DATE, true),
                parameter("teamId", ReportParameterType.TEAM, false),
                parameter("employeeId", ReportParameterType.EMPLOYEE, false),
                parameter("search", ReportParameterType.TEXT, false),
                parameter("active", ReportParameterType.BOOLEAN, false));
    }

    private static List<ReportParameterDefinition> with(List<ReportParameterDefinition> parameters,
                                                        ReportParameterDefinition extra) {
        List<ReportParameterDefinition> all = new ArrayList<>(parameters);
        all.add(extra);
        return List.copyOf(all);
    }

    private static ReportParameterDefinition parameter(String name, ReportParameterType type, boolean required) {
        return new ReportParameterDefinition(name, type, required, null, null);
    }

    private static List<String> names(Enum<?>[] values) {
        return Arrays.stream(values).map(Enum::name).toList();
    }

    /** Pairs of key and type. */
    private static List<ReportColumn> columns(Object... keysAndTypes) {
        List<ReportColumn> columns = new ArrayList<>();
        for (int i = 0; i < keysAndTypes.length; i += 2) {
            columns.add(new ReportColumn((String) keysAndTypes[i], (ReportColumnType) keysAndTypes[i + 1]));
        }
        return List.copyOf(columns);
    }

    /** Lower-case file extension of a format. */
    static String extension(ReportFormat format) {
        return format.name().toLowerCase(Locale.ROOT);
    }

    static String contentType(ReportFormat format) {
        return switch (format) {
            case CSV -> "text/csv;charset=UTF-8";
            case XLSX -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
            case PDF -> "application/pdf";
        };
    }
}
