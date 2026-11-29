package com.fiberglassaa.organization.api;

import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "A job site the employee may start work at today (job site picker). The app sorts by distance.")
public record AssignedJobSiteResponse(
        UUID id,
        @Schema(example = "FTTH Leipzig-Gohlis · Lot 3") String name,
        @Schema(example = "yard work and training") @Nullable String description,
        @Schema(example = "Georg-Schumann-Straße 118") @Nullable String address,
        @Schema(example = "04155") @Nullable String postalCode,
        @Schema(example = "Leipzig") @Nullable String city,
        @Nullable Double latitude,
        @Nullable Double longitude,
        IdName project,
        @Schema(description = "True when the employee is assigned to this specific site today (\"assigned today\"); false for other sites of their assigned projects.")
        boolean assignedToday) {
}
