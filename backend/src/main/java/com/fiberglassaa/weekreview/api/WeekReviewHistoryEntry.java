package com.fiberglassaa.weekreview.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "One step in a week's review history.")
public record WeekReviewHistoryEntry(
        WeekReviewAction action,
        Instant at,
        @Schema(description = "Absent for REOPENED (the system).") @Nullable UUID byUserId,
        @Schema(example = "Markus Vogel") @Nullable String byName,
        @Schema(description = "The clarification question or the approval note.") @Nullable String message,
        @Schema(description = "REOPENED only.") @Nullable WeekReopenReason reopenReason) {
}
