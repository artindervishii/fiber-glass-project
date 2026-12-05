package com.fiberglassaa.briefings.api;

import io.swagger.v3.oas.annotations.media.Schema;
import org.jspecify.annotations.Nullable;

@Schema(description = "Whom to ask about the briefing.")
public record MyBriefingContact(
        @Schema(example = "Markus Vogel") String name,
        @Schema(example = "+49 151 5550104") @Nullable String phone) {
}
