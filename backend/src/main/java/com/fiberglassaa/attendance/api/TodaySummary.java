package com.fiberglassaa.attendance.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import org.jspecify.annotations.Nullable;

@Schema(description = "Totals for the employee's current working day, as of serverTime.")
public record TodaySummary(
        @Schema(example = "2026-11-27") LocalDate date,
        @Schema(example = "242") int workedMinutes,
        @Schema(example = "30") int breakMinutes,
        @Schema(description = "Target from the work schedule (0 on days off).", example = "480") int targetMinutes,
        @Nullable Instant firstStartAt) {
}
