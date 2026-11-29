package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;

public record WorkScheduleRef(
        UUID id,
        @Schema(example = "Full time 40 h (Mon–Fri)") String name,
        @Schema(example = "2400") int weeklyMinutes) {
}
