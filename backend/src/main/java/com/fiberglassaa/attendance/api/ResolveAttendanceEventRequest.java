package com.fiberglassaa.attendance.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

public record ResolveAttendanceEventRequest(
        @NotNull ResolutionDecision decision,
        @Schema(description = "Apply the event at this time instead (ACCEPT only).") @Nullable Instant correctedOccurredAt,
        @Nullable @Size(max = 500) String note) {
}
