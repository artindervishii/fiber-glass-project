package com.fiberglassaa.timesheet.api;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Number of days in the period that carry each day status.")
public record DayStatusCounts(
        @Schema(example = "1") int missingClockOut,
        @Schema(example = "1") int correctionPending,
        @Schema(example = "0") int needsReview,
        @Schema(example = "2") int incomplete) {
}
