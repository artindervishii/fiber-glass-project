package com.fiberglassaa.reports;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.reports.api.ReportKey;
import com.fiberglassaa.reports.api.ReportParameters;
import com.fiberglassaa.timesheet.TimesheetSummaryFilter;
import java.time.LocalDate;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

/**
 * Runs catalog reports for the caller: hours and attendance need timesheets.read, leave reports leave.read, each for
 * the team or all employees. The list services behind them check the rest (scope, filters, period limits).
 */
@Component
class ReportRunner {

    private final ReportService reports;
    private final AccessScope accessScope;

    ReportRunner(ReportService reports, AccessScope accessScope) {
        this.reports = reports;
        this.accessScope = accessScope;
    }

    boolean canRun(ReportKey key) {
        ScopedPermission permission = switch (key) {
            case TIMESHEET_SUMMARY, ATTENDANCE_SESSIONS -> ScopedPermission.TIMESHEETS_READ;
            case LEAVE_REQUESTS, LEAVE_BALANCES -> ScopedPermission.LEAVE_READ;
        };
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
