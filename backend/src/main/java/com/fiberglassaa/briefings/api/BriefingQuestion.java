package com.fiberglassaa.briefings.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "A comprehension question with 2 to 4 options.")
public record BriefingQuestion(
        UUID id,
        @Schema(example = "What do you do when a cable is damaged?") String text,
        List<BriefingOption> options,
        @Schema(description = "Only for callers with briefings.manage; never in /me responses.")
        @Nullable UUID correctOptionId) {
}
