package com.fiberglassaa.timesheet.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Schema(description = "Progress is (workedMinutes + creditedMinutes) of targetMinutes; \"Work days 17 of 20\" is workedDays of workingDays.")
public record TimesheetMonthResponse(
        UUID employeeId,
        @Schema(pattern = "^\\d{4}-\\d{2}$", example = "2026-11") String month,
        LocalDate startDate,
        LocalDate endDate,
        @Schema(example = "9600") int targetMinutes,
        @Schema(example = "8350") int workedMinutes,
        @Schema(example = "480") int creditedMinutes,
        @Schema(example = "810") int breakMinutes,
        @Schema(example = "195") int overtimeMinutes,
        int remainingMinutes,
        @Schema(example = "20") int workingDays,
        @Schema(example = "17") int workedDays,
        @Schema(description = "ISO weeks touching the month; totals only count days inside the month.") List<TimesheetWeekTotal> weeks,
        @Schema(description = "Every day of the month.") List<TimesheetDaySummary> days) {
}
