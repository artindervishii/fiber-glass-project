package com.fiberglassaa.attendance.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import org.jspecify.annotations.Nullable;

@Schema(description = "Totals for the employee's current working day, as of serverTime. The day of an open session "
        + "is the day it started.")
public record TodaySummary(
        @Schema(example = "2026-11-27") LocalDate date,
        @Schema(description = "Includes the open session up to serverTime (without its breaks). A missing clock-out "
                + "counts 0.", example = "242") int workedMinutes,
        @Schema(description = "Includes an open break up to serverTime.", example = "30") int breakMinutes,
        @Schema(description = "Target from the work schedule (0 on days off).", example = "480") int targetMinutes,
        @Nullable Instant firstStartAt) {
}
