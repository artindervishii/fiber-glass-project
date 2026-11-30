package com.fiberglassaa.timesheet.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import org.jspecify.annotations.Nullable;

@Schema(description = "One employee's hours for the requested period. The figures are the ones the week and month "
        + "views (and the app) show for the same days.")
public record TimesheetSummaryRow(
        EmployeeRef employee,
        @Schema(description = "Absent when the employee is in no team.") @Nullable IdName team,
        @Schema(example = "9600") int targetMinutes,
        @Schema(example = "8350") int workedMinutes,
        @Schema(description = "Paid leave credited at the day's target.", example = "480") int creditedMinutes,
        @Schema(example = "810") int breakMinutes,
        @Schema(description = "Under the company overtime rule (default: per ISO week).", example = "195")
        int overtimeMinutes,
        @Schema(description = "max(0, target − worked − credited) of the whole period, future days included.",
                example = "770")
        int remainingMinutes,
        @Schema(description = "Shortfall of the days already over: per past workday max(0, target − worked − "
                + "credited). Today and future days do not count.", example = "95")
        int missingMinutes,
        @Schema(example = "20") int workingDays,
        @Schema(example = "17") int workedDays,
        @Schema(description = "Days with a missing clock-out or an attendance event waiting for review.",
                example = "1")
        int openIssues,
        DayStatusCounts statusDays) {
}
