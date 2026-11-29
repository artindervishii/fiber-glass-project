package com.fiberglassaa.scheduling.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record WorkScheduleResponse(
        UUID id,
        @Schema(example = "Full time 40 h (Mon–Fri)") String name,
        @Nullable String description,
        boolean active,
        @Schema(example = "2400") int weeklyMinutes,
        @Schema(description = "Always seven entries, Monday first.") List<WorkScheduleDay> days,
        long version) {
}
