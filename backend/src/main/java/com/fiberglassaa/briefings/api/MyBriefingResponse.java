package com.fiberglassaa.briefings.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "A briefing the caller has to confirm or has confirmed.")
public record MyBriefingResponse(
        UUID id,
        String title,
        LocalDate dueOn,
        BriefingRecipientStatus status,
        @Schema(description = "PENDING after the due date.") boolean overdue,
        @Nullable Instant confirmedAt,
        Instant publishedAt,
        boolean hasQuestions,
        boolean hasAttachment) {
}
