package com.fiberglassaa.qualifications.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record QualificationTypeResponse(
        UUID id,
        @Schema(example = "First aider") String name,
        @Nullable String description,
        @Schema(example = "24") @Nullable Integer defaultValidityMonths,
        @Schema(example = "30") int reminderDays,
        boolean active,
        @Schema(description = "True when qualification records of this type exist; then it can't be deleted, only "
                + "deactivated.") boolean inUse,
        long version) {
}
