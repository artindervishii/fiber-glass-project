package com.fiberglassaa.notifications.api;

import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "A published announcement as the publishers see it in the history (announcements.publish).")
public record PublishedAnnouncementResponse(
        UUID id,
        String title,
        String body,
        AnnouncementAudience audience,
        @Schema(description = "Target teams with their names as published; empty for ALL.") List<IdName> teams,
        Instant publishedAt,
        AnnouncementAuthor publishedBy,
        @Nullable Instant eventStartsAt,
        @Nullable Instant eventEndsAt,
        @Nullable String locationName,
        @Nullable String locationAddress,
        @Schema(description = "Audience size when it was published (the author is not part of it).", example = "42")
        int recipientCount,
        @Schema(description = "Recipients who have opened or marked the notification as read.", example = "31")
        int readCount,
        @Schema(description = "Recipients are asked to confirm that they have read it.")
        boolean confirmationRequested,
        @Schema(description = "Recipients whose app has been in contact since it was published, or who read it.",
                example = "41")
        int deliveredCount,
        @Schema(description = "Recipients who confirmed that they have read it.", example = "12")
        int confirmedCount,
        @Schema(description = "When the last reminder went out.") @Nullable Instant lastRemindedAt,
        AnnouncementPriority priority) {
}
