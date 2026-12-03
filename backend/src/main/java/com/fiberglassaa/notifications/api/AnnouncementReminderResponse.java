package com.fiberglassaa.notifications.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

@Schema(description = "A reminder push to the recipients who have not read the announcement yet, or not confirmed "
        + "it when confirmation was requested.")
public record AnnouncementReminderResponse(
        @Schema(description = "Recipients the reminder was for; 0 when everyone is done.", example = "19")
        int remindedCount,
        @Schema(description = "Absent when nobody was left to remind.") @Nullable Instant remindedAt) {
}
