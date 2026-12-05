package com.fiberglassaa.briefings.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;

@Schema(description = "One answer option of a comprehension question.")
public record BriefingOption(UUID id, @Schema(example = "Stop work and secure the trench") String text) {
}
