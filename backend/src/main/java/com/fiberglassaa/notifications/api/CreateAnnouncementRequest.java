package com.fiberglassaa.notifications.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "A new announcement, sent now (status absent or SENT), scheduled (SCHEDULED with scheduledFor) "
        + "or saved as a draft (DRAFT: the body and the audience's teams or employees may still be missing).")
public record CreateAnnouncementRequest(
        @Schema(example = "Winter safety briefing") @NotBlank @Size(max = 120) String title,
        @Schema(description = "Required unless DRAFT.") @Nullable @Size(max = 2000) String body,
        @NotNull AnnouncementAudience audience,
        @Schema(description = "TEAMS only; required unless DRAFT.") @Nullable @Size(max = 50) List<@NotNull UUID> teamIds,
        @Schema(description = "EMPLOYEES only (active employees); required unless DRAFT.")
        @Nullable @Size(max = 500) List<@NotNull UUID> employeeIds,
        @Schema(description = "Optional event the announcement is about.") @Nullable Instant eventStartsAt,
        @Nullable Instant eventEndsAt,
        @Schema(example = "Leipzig depot") @Nullable @Size(max = 150) String locationName,
        @Schema(example = "Torgauer Straße 231, 04347 Leipzig") @Nullable @Size(max = 255) String locationAddress,
        @Schema(description = "Ask recipients to confirm that they have read it. Absent means no.")
        @Nullable Boolean confirmationRequested,
        @Schema(description = "NORMAL: listed in the app, no push. IMPORTANT: push, pinned at the top of the app's list "
                + "for 24 h. URGENT: push with sound. Absent means IMPORTANT.")
        @Nullable AnnouncementPriority priority,
        @Schema(description = "What to do with it: SENT (default) sends it now, SCHEDULED at scheduledFor, DRAFT only "
                + "saves it.")
        @Nullable AnnouncementStatus status,
        @Schema(description = "SCHEDULED only; in the future.") @Nullable Instant scheduledFor) {
}
