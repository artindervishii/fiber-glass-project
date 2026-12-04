package com.fiberglassaa.notifications.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Edits a draft or scheduled announcement, with the same fields as a new one. status: absent keeps "
        + "it as it is, DRAFT turns a scheduled one back into a draft, SCHEDULED (re)schedules it, SENT sends it now. "
        + "scheduledFor: absent keeps the scheduled time.")
public record UpdateAnnouncementRequest(
        @Schema(example = "Winter safety briefing") @NotBlank @Size(max = 120) String title,
        @Schema(description = "Required unless DRAFT.") @Nullable @Size(max = 2000) String body,
        @NotNull AnnouncementAudience audience,
        @Schema(description = "TEAMS only; required unless DRAFT.") @Nullable @Size(max = 50) List<@NotNull UUID> teamIds,
        @Schema(description = "EMPLOYEES only (active employees); required unless DRAFT.")
        @Nullable @Size(max = 500) List<@NotNull UUID> employeeIds,
        @Nullable Instant eventStartsAt,
        @Nullable Instant eventEndsAt,
        @Nullable @Size(max = 150) String locationName,
        @Nullable @Size(max = 255) String locationAddress,
        @Schema(description = "Absent means no.") @Nullable Boolean confirmationRequested,
        @Schema(description = "Absent means IMPORTANT.") @Nullable AnnouncementPriority priority,
        @Nullable AnnouncementStatus status,
        @Schema(description = "SCHEDULED only; in the future.") @Nullable Instant scheduledFor,
        @Schema(description = "The version this edit is based on; CONFLICT when someone changed it meanwhile.")
        @NotNull Long version) {
}
