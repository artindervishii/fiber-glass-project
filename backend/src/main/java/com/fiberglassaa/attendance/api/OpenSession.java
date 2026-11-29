package com.fiberglassaa.attendance.api;

import com.fiberglassaa.common.api.JobSiteRef;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "The currently open working session.")
public record OpenSession(
        UUID id,
        @Schema(example = "2026-11-27T06:12:00Z") Instant startedAt,
        @Nullable JobSiteRef jobSite,
        @Schema(description = "Whether a location was saved at start (\"Location saved at start · 07:12\").")
        @Nullable LocationStatus startLocationStatus,
        @Schema(description = "Breaks of this session, oldest first, including the running one.") List<BreakPeriod> breaks,
        @Schema(description = "Set while on break.") @Nullable Instant currentBreakStartedAt) {
}
