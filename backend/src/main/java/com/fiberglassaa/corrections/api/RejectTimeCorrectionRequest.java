package com.fiberglassaa.corrections.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

public record RejectTimeCorrectionRequest(
        @Nullable @Size(max = 500) String response,
        @Schema(description = "Values the reviewer would accept.") @Nullable @Valid TimeValues proposal) {
}
