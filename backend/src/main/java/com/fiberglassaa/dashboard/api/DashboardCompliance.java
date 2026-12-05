package com.fiberglassaa.dashboard.api;

import io.swagger.v3.oas.annotations.media.Schema;
import org.jspecify.annotations.Nullable;

@Schema(description = "Qualifications and safety briefings within the caller's scope. The qualification counts are "
        + "present when the caller reads others' qualifications (qualifications.read TEAM/ALL or "
        + "qualifications.manage), the briefing counts with briefings.manage or briefings.read TEAM/ALL.")
public record DashboardCompliance(
        @Schema(description = "Current records (one per active employee and active type) expiring soon.",
                example = "3")
        @Nullable Integer qualificationsExpiringSoon,
        @Schema(description = "Current records that have expired.", example = "1")
        @Nullable Integer qualificationsExpired,
        @Schema(description = "Pending recipients of published briefings past their due date.", example = "4")
        @Nullable Integer briefingsOverdueRecipients,
        @Schema(description = "Published briefings that still wait for at least one confirmation.", example = "2")
        @Nullable Integer briefingsOpen) {
}
