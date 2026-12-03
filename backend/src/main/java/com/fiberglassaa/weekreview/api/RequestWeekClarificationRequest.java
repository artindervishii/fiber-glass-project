package com.fiberglassaa.weekreview.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

public record RequestWeekClarificationRequest(
        @Schema(description = "The question for the employee; shown to them in the app's notifications.",
                example = "Tuesday has no break. Did you take one?")
        @NotBlank @Size(max = 1000) String message,
        @Schema(description = "Version from the last read; CONFLICT when the week changed since.") @Nullable Long version) {
}
