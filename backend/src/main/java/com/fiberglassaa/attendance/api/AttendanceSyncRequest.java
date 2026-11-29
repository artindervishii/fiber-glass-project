package com.fiberglassaa.attendance.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public record AttendanceSyncRequest(
        @NotBlank @Size(max = 100) String deviceId,
        @Schema(description = "Device clock when the batch was sent; used to estimate clock skew.") @NotNull Instant sentAt,
        @Schema(description = "Sorted by occurredAt, at most 200 per batch.") @NotEmpty @Size(max = 200) List<@Valid @NotNull AttendanceEventInput> events) {
}
