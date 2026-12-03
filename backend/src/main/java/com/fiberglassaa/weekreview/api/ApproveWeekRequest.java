package com.fiberglassaa.weekreview.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

public record ApproveWeekRequest(
        @Schema(description = "Optional note for the history.") @Nullable @Size(max = 500) String note,
        @Schema(description = "Version from the last read; CONFLICT when the week changed since.") @Nullable Long version) {
}
