package com.fiberglassaa.attendance.api;

import com.fiberglassaa.common.error.ErrorCode;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record AttendanceSyncResult(
        UUID clientEventId,
        SyncResultStatus status,
        @Schema(description = "Why it was rejected or needs review, e.g. ATTENDANCE_INVALID_TRANSITION.") @Nullable ErrorCode code,
        @Schema(description = "Server ID of the stored event.") @Nullable UUID eventId) {
}
