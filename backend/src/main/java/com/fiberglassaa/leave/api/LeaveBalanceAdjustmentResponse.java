package com.fiberglassaa.leave.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "One adjustment of a year's leave balance.")
public record LeaveBalanceAdjustmentResponse(
        UUID id,
        UUID employeeId,
        @Schema(example = "2026") int year,
        @Schema(example = "2") int days,
        String reason,
        Instant createdAt,
        @Nullable UUID createdByUserId,
        @Schema(description = "Display name of the person who made it, when known.", example = "Anna Weber")
        @Nullable String createdByName) {
}
