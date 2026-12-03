package com.fiberglassaa.reports;

import static com.fiberglassaa.reports.api.ReportColumnType.DATE;
import static com.fiberglassaa.reports.api.ReportColumnType.DATETIME;
import static com.fiberglassaa.reports.api.ReportColumnType.DAYS;
import static com.fiberglassaa.reports.api.ReportColumnType.MINUTES;
import static com.fiberglassaa.reports.api.ReportColumnType.NUMBER;
import static com.fiberglassaa.reports.api.ReportColumnType.TEXT;

import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import com.fiberglassaa.reports.api.ReportCategory;
import com.fiberglassaa.reports.api.ReportColumn;
import com.fiberglassaa.reports.api.ReportColumnType;
import com.fiberglassaa.reports.api.ReportDefinitionResponse;
import com.fiberglassaa.reports.api.ReportFormat;
import com.fiberglassaa.reports.api.ReportKey;
import com.fiberglassaa.reports.api.ReportParameterDefinition;
import com.fiberglassaa.reports.api.ReportParameterType;
import com.fiberglassaa.timesheet.TimesheetSummaryService;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/** The reports of the catalog: columns (in file order), filters and the English names files use. */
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

    private static final List<ReportFormat> FORMATS = List.of(ReportFormat.CSV, ReportFormat.XLSX, ReportFormat.PDF);

    private ReportCatalog() {
    }

    static ReportCategory category(ReportKey key) {
        return switch (key) {
            case TIMESHEET_SUMMARY -> ReportCategory.HOURS;
            case ATTENDANCE_SESSIONS -> ReportCategory.ATTENDANCE;
            case LEAVE_REQUESTS, LEAVE_BALANCES -> ReportCategory.LEAVE;
        };
    }

    static List<ReportColumn> columns(ReportKey key) {
        return switch (key) {
            case TIMESHEET_SUMMARY -> TIMESHEET_COLUMNS;
            case ATTENDANCE_SESSIONS -> ATTENDANCE_COLUMNS;
            case LEAVE_REQUESTS -> LEAVE_REQUEST_COLUMNS;
            case LEAVE_BALANCES -> LEAVE_BALANCE_COLUMNS;
        };
    }

    static ReportDefinitionResponse definition(ReportKey key) {
        boolean period = key == ReportKey.TIMESHEET_SUMMARY || key == ReportKey.ATTENDANCE_SESSIONS;
        return new ReportDefinitionResponse(key, category(key), FORMATS, parameters(key), columns(key),
                period ? TimesheetSummaryService.MAX_PERIOD_DAYS : null, PREVIEW_ROW_LIMIT);
    }

    /** The English title of PDF files. */
    static String title(ReportKey key) {
        return switch (key) {
            case TIMESHEET_SUMMARY -> "Hours summary";
            case ATTENDANCE_SESSIONS -> "Attendance sessions";
            case LEAVE_REQUESTS -> "Leave requests";
            case LEAVE_BALANCES -> "Leave balances";
        };
    }

    /** The English header of a column in XLSX and PDF files: the key in words ("workedMinutes" → "Worked minutes"). */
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
            case TIMESHEET_SUMMARY, ATTENDANCE_SESSIONS -> List.of(
                    parameter("from", ReportParameterType.DATE, true),
                    parameter("to", ReportParameterType.DATE, true),
                    parameter("teamId", ReportParameterType.TEAM, false),
                    parameter("employeeId", ReportParameterType.EMPLOYEE, false),
                    parameter("search", ReportParameterType.TEXT, false),
                    parameter("active", ReportParameterType.BOOLEAN, false));
            case LEAVE_REQUESTS -> List.of(
                    parameter("from", ReportParameterType.DATE, false),
                    parameter("to", ReportParameterType.DATE, false),
                    parameter("teamId", ReportParameterType.TEAM, false),
                    parameter("employeeId", ReportParameterType.EMPLOYEE, false),
                    new ReportParameterDefinition("leaveStatus", ReportParameterType.ENUM, false,
                            names(LeaveRequestStatus.values())),
                    new ReportParameterDefinition("leaveType", ReportParameterType.ENUM, false,
                            names(LeaveType.values())));
            case LEAVE_BALANCES -> List.of(
                    parameter("year", ReportParameterType.YEAR, true),
                    parameter("teamId", ReportParameterType.TEAM, false),
                    parameter("search", ReportParameterType.TEXT, false),
                    parameter("active", ReportParameterType.BOOLEAN, false));
        };
    }

    private static ReportParameterDefinition parameter(String name, ReportParameterType type, boolean required) {
        return new ReportParameterDefinition(name, type, required, null);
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
