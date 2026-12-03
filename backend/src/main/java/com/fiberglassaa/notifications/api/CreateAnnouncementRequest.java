package com.fiberglassaa.notifications.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record CreateAnnouncementRequest(
        @Schema(example = "Winter safety briefing") @NotBlank @Size(max = 120) String title,
        @NotBlank @Size(max = 2000) String body,
        @NotNull AnnouncementAudience audience,
        @Schema(description = "Required for TEAMS.") @Nullable @Size(max = 50) List<@NotNull UUID> teamIds,
        @Schema(description = "Optional event the announcement is about.") @Nullable Instant eventStartsAt,
        @Nullable Instant eventEndsAt,
        @Schema(example = "Leipzig depot") @Nullable @Size(max = 150) String locationName,
        @Schema(example = "Torgauer Straße 231, 04347 Leipzig") @Nullable @Size(max = 255) String locationAddress,
        @Schema(description = "Ask recipients to confirm that they have read it. Absent means no.")
        @Nullable Boolean confirmationRequested,
        @Schema(description = "NORMAL: listed in the app, no push. IMPORTANT: push, pinned at the top of the app's list "
                + "for 24 h. URGENT: push with sound. Absent means IMPORTANT.")
        @Nullable AnnouncementPriority priority) {
}
