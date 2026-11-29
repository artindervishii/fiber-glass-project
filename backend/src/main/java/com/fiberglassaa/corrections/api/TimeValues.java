package com.fiberglassaa.corrections.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

@Schema(description = "Start, end and break of a session; only the values relevant to the correction type are set.")
public record TimeValues(
        @Schema(example = "2026-11-26T06:05:00Z") @Nullable Instant startAt,
        @Schema(example = "2026-11-26T15:10:00Z") @Nullable Instant endAt,
        @Schema(example = "45") @Nullable @Min(0) @Max(1440) Integer breakMinutes) {
}
