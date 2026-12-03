package com.fiberglassaa.weekreview.api;

import com.fiberglassaa.common.api.EmployeeRef;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "The review of one employee's ISO week (Monday to Sunday).")
public record WeekReviewResponse(
        EmployeeRef employee,
        @Schema(example = "2026-11-23") LocalDate weekStart,
        @Schema(example = "2026-11-29") LocalDate weekEnd,
        WeekReviewStatus status,
        @Schema(description = "The latest approval or clarification request.") @Nullable Instant reviewedAt,
        @Nullable UUID reviewedByUserId,
        @Schema(example = "Markus Vogel") @Nullable String reviewedByName,
        @Schema(description = "CLARIFICATION_REQUESTED: the question; APPROVED: the optional note.")
        @Nullable String message,
        @Schema(description = "REOPENED only.") @Nullable Instant reopenedAt,
        @Schema(description = "REOPENED only.") @Nullable WeekReopenReason reopenReason,
        @Schema(description = "Oldest first.") List<WeekReviewHistoryEntry> history,
        @Schema(description = "Send back when approving or asking; 0 while NOT_REVIEWED.") long version) {
}
