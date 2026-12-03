package com.fiberglassaa.audit.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "One entry of an employee's activity: an audited change about them.")
public record ActivityEntryResponse(
        UUID id,
        Instant occurredAt,
        @Schema(example = "LEAVE_REQUEST_APPROVED") String action,
        @Schema(example = "LEAVE_REQUEST") String entityType,
        @Nullable UUID entityId,
        @Nullable UUID actorUserId,
        @Schema(description = "Absent for system actions.", example = "Markus Vogel") @Nullable String actorName,
        @Schema(description = "Only for callers with audit.read; IDs and changed values, never secrets or medical "
                + "content.")
        @Nullable Map<String, Object> details) {
}
