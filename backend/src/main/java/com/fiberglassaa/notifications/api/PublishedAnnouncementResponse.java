package com.fiberglassaa.notifications.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "An announcement as publishers see it (announcements.publish): sent, scheduled or a draft.")
public record PublishedAnnouncementResponse(
        UUID id,
        AnnouncementStatus status,
        String title,
        @Schema(description = "Empty only in a draft without text yet.") String body,
        AnnouncementAudience audience,
        @Schema(description = "TEAMS: the teams, with their names as sent (or as now, before sending); empty otherwise.")
        List<IdName> teams,
        @Schema(description = "EMPLOYEES: the chosen employees; empty otherwise.") List<EmployeeRef> employees,
        AnnouncementPriority priority,
        @Schema(description = "SCHEDULED: when it goes out. Kept after a scheduled announcement was sent.")
        @Nullable Instant scheduledFor,
        @Schema(description = "When it was sent; absent before.") @Nullable Instant publishedAt,
        @Schema(description = "Who last saved, scheduled or sent it.") AnnouncementAuthor publishedBy,
        @Nullable Instant eventStartsAt,
        @Nullable Instant eventEndsAt,
        @Nullable String locationName,
        @Nullable String locationAddress,
        @Schema(description = "SENT: the audience when it was sent. Before: the audience as it is now. The author is "
                + "not part of it.", example = "42")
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
        Instant createdAt,
        Instant updatedAt,
        @Schema(description = "Send it back with an edit (PUT).") long version) {
}
