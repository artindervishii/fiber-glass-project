package com.fiberglassaa.scheduling.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.DayOfWeek;

public record WorkScheduleDay(
        @NotNull DayOfWeek dayOfWeek,
        @Schema(example = "480") @NotNull @Min(0) @Max(1440) Integer targetMinutes) {
}
