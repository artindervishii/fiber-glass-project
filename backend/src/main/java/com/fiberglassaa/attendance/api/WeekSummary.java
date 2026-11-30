package com.fiberglassaa.attendance.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Current ISO week for the Home week strip. The strip total is workedMinutes + creditedMinutes.")
public record WeekSummary(
        @Schema(example = "2026") int isoYear,
        @Schema(example = "48") int isoWeek,
        @Schema(description = "Recorded work, including the open session up to serverTime.", example = "1039")
        int workedMinutes,
        @Schema(description = "Paid leave credited at the day's target.", example = "480") int creditedMinutes,
        @Schema(example = "2400") int targetMinutes,
        @Schema(description = "Seven days, Monday first.") List<WeekDaySummary> days) {
}
