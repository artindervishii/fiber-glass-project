package com.fiberglassaa.notifications.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "In-app notification. System notifications are localized by the app from type + params.")
public record NotificationResponse(
        UUID id,
        NotificationType type,
        @Schema(description = "Safe values for the localized text, e.g. {\"startDate\": \"2026-12-21\"}. Never medical details.")
        Map<String, String> params,
        @Schema(description = "Announcements and team updates only.") @Nullable String title,
        @Schema(description = "Announcements and team updates only.") @Nullable String body,
        Instant createdAt,
        @Nullable Instant readAt,
        NotificationTarget target,
        @Schema(description = "Announcements and team updates only.") @Nullable AnnouncementPriority priority,
        @Schema(description = "IMPORTANT announcements only: keep it at the top of the list until then.")
        @Nullable Instant pinnedUntil) {
}
