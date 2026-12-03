package com.fiberglassaa.attendance.api;

import com.fiberglassaa.common.error.ErrorCode;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "The current verdict on one of the caller's synced events.")
public record AttendanceEventVerdict(
        UUID clientEventId,
        EventVerdictStatus status,
        @Schema(description = "Why it was rejected or needs review, when known.") @Nullable ErrorCode code) {
}
