package com.fiberglassaa.timesheet.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Schema(description = "Progress is (workedMinutes + creditedMinutes) of targetMinutes.")
public record TimesheetWeekResponse(
        UUID employeeId,
        @Schema(example = "2026") int isoYear,
        @Schema(example = "48") int isoWeek,
        @Schema(example = "2026-11-23") LocalDate startDate,
        @Schema(example = "2026-11-29") LocalDate endDate,
        @Schema(description = "Public holidays reduce the target.", example = "2400") int targetMinutes,
        @Schema(example = "1039") int workedMinutes,
        @Schema(example = "480") int creditedMinutes,
        @Schema(example = "90") int breakMinutes,
        @Schema(example = "0") int overtimeMinutes,
        @Schema(description = "max(0, target − worked − credited).", example = "881") int remainingMinutes,
        @Schema(description = "Days with a target.", example = "5") int workingDays,
        @Schema(description = "Days with recorded work or credited leave.", example = "3") int workedDays,
        @Schema(description = "Seven days, Monday first.") List<TimesheetDaySummary> days) {
}
