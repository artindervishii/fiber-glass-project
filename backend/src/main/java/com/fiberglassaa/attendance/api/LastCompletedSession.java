package com.fiberglassaa.attendance.api;

import com.fiberglassaa.common.api.JobSiteRef;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Most recent session finished today (Work completed / Completed states).")
public record LastCompletedSession(
        UUID id,
        Instant startedAt,
        Instant endedAt,
        int workedMinutes,
        int breakMinutes,
        @Nullable JobSiteRef jobSite,
        @Schema(description = "Whether a location was saved at stop.") @Nullable LocationStatus stopLocationStatus) {
}
