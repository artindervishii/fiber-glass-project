package com.fiberglassaa.briefings.api;

import com.fiberglassaa.common.api.EmployeeRef;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "A briefing in lists. Counts cover the recipients in the caller's scope (team readers see their "
        + "teams' members only); zero for drafts.")
public record BriefingSummaryResponse(
        UUID id,
        String title,
        BriefingStatus status,
        LocalDate dueOn,
        @Nullable Instant publishedAt,
        @Nullable Integer repeatEveryMonths,
        BriefingAudienceType audienceType,
        @Schema(example = "24") int recipients,
        @Schema(example = "19") int confirmed,
        @Schema(description = "Pending after the due date (published briefings only).", example = "2") int overdue,
        @Nullable UUID previousBriefingId,
        @Schema(description = "When the next round is published automatically (published, repeating, no successor yet).")
        @Nullable LocalDate nextRoundOn,
        @Nullable EmployeeRef createdBy,
        Instant updatedAt,
        long version) {
}
