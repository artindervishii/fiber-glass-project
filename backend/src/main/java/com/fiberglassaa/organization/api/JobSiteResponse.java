package com.fiberglassaa.organization.api;

import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record JobSiteResponse(
        UUID id,
        IdName project,
        @Schema(example = "FTTH Leipzig-Gohlis · Lot 3") String name,
        @Schema(description = "Short hint shown in the job site picker.", example = "yard work and training") @Nullable String description,
        @Schema(example = "Georg-Schumann-Straße 118") @Nullable String addressLine,
        @Schema(example = "04155") @Nullable String postalCode,
        @Schema(example = "Leipzig") @Nullable String city,
        @Schema(example = "DE") @Nullable String countryCode,
        @Schema(example = "51.3612") @Nullable Double latitude,
        @Schema(example = "12.3634") @Nullable Double longitude,
        boolean active,
        Instant createdAt,
        Instant updatedAt,
        long version) {
}
