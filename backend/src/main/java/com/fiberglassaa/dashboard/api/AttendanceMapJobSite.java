package com.fiberglassaa.dashboard.api;

import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "A job site to draw on the map: those of the day's sessions.")
public record AttendanceMapJobSite(
        UUID id,
        String name,
        IdName project,
        @Nullable Double latitude,
        @Nullable Double longitude,
        @Schema(example = "Georg-Schumann-Straße 118, 04155 Leipzig") @Nullable String address) {
}
