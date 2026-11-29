package com.fiberglassaa.attendance.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.JobSiteRef;
import com.fiberglassaa.common.error.ErrorCode;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "A stored attendance event (management view).")
public record AttendanceEventResponse(
        UUID id,
        EmployeeRef employee,
        UUID clientEventId,
        AttendanceEventType type,
        Instant occurredAt,
        Instant receivedAt,
        @Nullable Instant clientSentAt,
        @Schema(description = "Device clock minus server clock at receipt, seconds.") @Nullable Long clockSkewSeconds,
        String timeZone,
        @Nullable JobSiteRef jobSite,
        @Nullable LocationResponse location,
        String deviceId,
        AttendanceEventStatus status,
        @Nullable ErrorCode code,
        @Nullable UUID voidsClientEventId,
        @Nullable EventResolution resolution) {
}
