package com.fiberglassaa.notifications.api;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Who an announcement would reach if it were sent now (\"24 employees · 23 devices reachable · "
        + "1 last seen yesterday\"). Counts only.")
public record AnnouncementAudiencePreview(
        @Schema(description = "Active employees in the audience; the author is not part of it.", example = "24")
        int recipientCount,
        @Schema(description = "Recipients with a phone registered for push notifications.", example = "23")
        int pushReachableCount,
        @Schema(description = "Recipients whose app has not been in contact today (company time zone), or never "
                + "within the last 30 days.", example = "1")
        int notSeenTodayCount) {
}
