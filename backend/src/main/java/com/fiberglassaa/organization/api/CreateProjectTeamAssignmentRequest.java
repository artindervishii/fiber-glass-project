package com.fiberglassaa.organization.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record CreateProjectTeamAssignmentRequest(
        @NotNull UUID teamId,
        @Schema(description = "A job site of the project; omit for all of the project's job sites.")
        @Nullable UUID jobSiteId,
        @NotNull LocalDate validFrom,
        @Schema(description = "Inclusive; omit for open-ended.") @Nullable LocalDate validTo) {
}
