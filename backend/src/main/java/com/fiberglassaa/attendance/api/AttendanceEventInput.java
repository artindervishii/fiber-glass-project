package com.fiberglassaa.attendance.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "One attendance action from the device outbox.")
public record AttendanceEventInput(
        @Schema(description = "UUID v4 generated on the device; the idempotency key.") @NotNull UUID clientEventId,
        @NotNull AttendanceEventType type,
        @Schema(description = "When it happened on the device (UTC). Hours are computed from this.", example = "2026-11-27T06:12:00Z")
        @NotNull Instant occurredAt,
        @Schema(description = "IANA time zone of the device at that moment.", example = "Europe/Berlin")
        @NotBlank @Size(max = 64) String timeZone,
        @Schema(description = "For WORK_START.") @Nullable UUID jobSiteId,
        @Schema(description = "For WORK_START and WORK_STOP only.") @Nullable @Valid LocationInput location,
        @Schema(description = "For VOID: the WORK_START being undone.") @Nullable UUID voidsClientEventId) {
}
