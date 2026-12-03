package com.fiberglassaa.dashboard.api;

import com.fiberglassaa.attendance.api.AttendanceEventStatus;
import com.fiberglassaa.attendance.api.LocationStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

@Schema(description = "A recorded start or stop: when, where (if captured) and how the server took the event.")
public record AttendanceMapPoint(
        @Schema(description = "When it happened (occurredAt).") Instant at,
        LocationStatus locationStatus,
        @Nullable Double latitude,
        @Nullable Double longitude,
        @Nullable Double accuracyMeters,
        @Nullable String address,
        @Schema(description = "ACCEPTED, NEEDS_REVIEW (e.g. no location, large clock skew) or REJECTED.")
        AttendanceEventStatus eventStatus,
        @Schema(description = "Received by the server noticeably after it happened (offline, synced later).")
        boolean syncedLate) {
}
