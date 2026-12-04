package com.fiberglassaa.reports;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.reports.api.ReportApprovalWeeks;
import com.fiberglassaa.reports.api.ReportKey;
import com.fiberglassaa.reports.api.ReportParameters;
import com.fiberglassaa.timesheet.TimesheetSummaryFilter;
import java.time.LocalDate;
import java.util.Optional;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

/**
 * Runs catalog reports for the caller: hours and attendance reports need timesheets.read, leave reports leave.read,
 * each for the team or all employees. The list services behind them check the rest (scope, filters, period limits).
 */
@Component
class ReportRunner {

    private final ReportService reports;
    private final HoursReports hours;
    private final AccessScope accessScope;

    ReportRunner(ReportService reports, HoursReports hours, AccessScope accessScope) {
        this.reports = reports;
        this.hours = hours;
        this.accessScope = accessScope;
    }

    /** The absence report also lists leave requests, so it needs leave.read team/all as well. */
    boolean canRun(ReportKey key) {
        return switch (key) {
            case LEAVE_REQUESTS, LEAVE_BALANCES -> manages(ScopedPermission.LEAVE_READ);
            case ABSENCES -> manages(ScopedPermission.TIMESHEETS_READ) && manages(ScopedPermission.LEAVE_READ);
            case TIMESHEET_SUMMARY, ATTENDANCE_SESSIONS, WORKING_HOURS, OVERTIME, BREAK_DURATIONS, MONTHLY_TIMESHEETS,
                 TEAM_HOURS, PROJECT_HOURS, PAYROLL_PREPARATION -> manages(ScopedPermission.TIMESHEETS_READ);
        };
    }

    private boolean manages(ScopedPermission permission) {
        return accessScope.scopeOf(permission).orElse(Scope.SELF) != Scope.SELF;
    }

    /** Checks access and filters now; the rows are produced when the body runs. */
    PreparedReport prepare(ReportKey key, ReportParameters parameters) {
        if (!canRun(key)) {
            throw ApiException.forbidden();
        }
        return switch (key) {
            case TIMESHEET_SUMMARY -> reports.prepareTimesheets(period(parameters));
            case ATTENDANCE_SESSIONS -> reports.prepareAttendance(period(parameters));
            case LEAVE_REQUESTS -> reports.prepareLeave(new LeaveExportFilter(parameters.leaveStatus(),
                    parameters.leaveType(), parameters.employeeId(), parameters.teamId(), parameters.from(),
                    parameters.to()));
            case LEAVE_BALANCES -> reports.prepareLeaveBalances(required(parameters.year(), "year"),
                    parameters.teamId(), parameters.search(), parameters.active());
            case WORKING_HOURS -> hours.workingHours(period(parameters));
            case OVERTIME -> hours.overtime(period(parameters));
            case BREAK_DURATIONS -> hours.breakDurations(period(parameters));
            case MONTHLY_TIMESHEETS -> hours.monthlyTimesheets(period(parameters), parameters.approval());
            case ABSENCES -> hours.absences(period(parameters));
            case TEAM_HOURS -> hours.teamHours(period(parameters));
            case PROJECT_HOURS -> hours.projectHours(period(parameters), parameters.projectId());
            case PAYROLL_PREPARATION -> hours.payrollPreparation(period(parameters), parameters.approval());
        };
    }

    /**
     * The weeks of the period with their review status and inclusion, for the reports with an approval option; empty
     * for the others. Checks access and filters as {@link #prepare} does.
     */
    Optional<ReportApprovalWeeks> approvalWeeks(ReportKey key, ReportParameters parameters) {
        if (!canRun(key)) {
            throw ApiException.forbidden();
        }
        return switch (key) {
            case MONTHLY_TIMESHEETS, PAYROLL_PREPARATION ->
                    Optional.of(hours.approvalWeeks(period(parameters), parameters.approval()));
            default -> Optional.empty();
        };
    }

    private static TimesheetSummaryFilter period(ReportParameters parameters) {
        LocalDate from = required(parameters.from(), "from");
        LocalDate to = required(parameters.to(), "to");
        return new TimesheetSummaryFilter(from, to, parameters.teamId(), parameters.employeeId(), parameters.search(),
                parameters.active());
    }

    private static <T> T required(@Nullable T value, String parameter) {
        if (value == null) {
            throw ApiException.invalidField("parameters." + parameter, FieldErrorCode.REQUIRED);
        }
        return value;
    }
}
