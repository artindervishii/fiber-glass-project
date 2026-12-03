package com.fiberglassaa.audit.api;

import com.fiberglassaa.common.api.EmployeeRef;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "One audited change or sensitive access.")
public record AuditEventResponse(
        UUID id,
        Instant occurredAt,
        @Nullable UUID actorUserId,
        @Schema(description = "The actor's employee name, or the account's email for accounts without an employee "
                + "record. Absent for system actions.", example = "Arben Krasniqi")
        @Nullable String actorName,
        @Schema(example = "LEAVE_REQUEST_APPROVED") String action,
        @Schema(example = "LEAVE_REQUEST") String entityType,
        @Nullable UUID entityId,
        @Nullable UUID subjectEmployeeId,
        @Schema(description = "The employee the record is about, when known.") @Nullable EmployeeRef subject,
        @Nullable String requestId,
        @Schema(description = "IDs and changed values; never secrets or medical content.") @Nullable Map<String, Object> details) {
}
