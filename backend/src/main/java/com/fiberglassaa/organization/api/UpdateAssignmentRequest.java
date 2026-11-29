package com.fiberglassaa.organization.api;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record UpdateAssignmentRequest(
        @Nullable UUID jobSiteId,
        @NotNull LocalDate validFrom,
        @Nullable LocalDate validTo,
        @NotNull Long version) {
}
