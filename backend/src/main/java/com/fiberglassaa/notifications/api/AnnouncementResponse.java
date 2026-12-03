package com.fiberglassaa.notifications.api;

import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Company announcement or team update (Company news detail).")
public record AnnouncementResponse(
        UUID id,
        String title,
        String body,
        AnnouncementAudience audience,
        @Schema(description = "Target teams for TEAMS; empty for ALL (\"All crews\").") List<IdName> teams,
        Instant publishedAt,
        @Schema(example = "Markus Vogel") @Nullable String publishedByName,
        @Schema(example = "Site Supervisor") @Nullable String publishedByJobTitle,
        @Nullable Instant eventStartsAt,
        @Nullable Instant eventEndsAt,
        @Nullable String locationName,
        @Nullable String locationAddress,
        @Schema(description = "Management responses only.") @Nullable Integer recipientCount,
        @Schema(description = "Recipients are asked to confirm that they have read it "
                + "(POST /me/announcements/{id}/confirm).")
        boolean confirmationRequested,
        @Schema(description = "When I confirmed it; in my own copy only.") @Nullable Instant confirmedAt,
        AnnouncementPriority priority) {
}
