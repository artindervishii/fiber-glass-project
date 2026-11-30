package com.fiberglassaa.attendance.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;

public record WeekDaySummary(
        @Schema(example = "2026-11-23") LocalDate date,
        DayKind kind,
        @Schema(description = "Recorded work, including the open session up to serverTime.", example = "507")
        int workedMinutes,
        @Schema(description = "Paid leave credited for the day.", example = "0") int creditedMinutes) {
}
