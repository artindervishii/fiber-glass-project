package com.fiberglassaa.notifications.api;

import com.fiberglassaa.common.api.EmployeeRef;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "A dashboard alert for a reviewer (in-app only, no push).")
public record AlertResponse(
        UUID id,
        AlertType type,
        AlertCategory category,
        @Schema(description = "The employee it is about; absent on personal alerts (REPORT_EXPORT_READY, "
                + "REPORT_EXPORT_FAILED) and on BRIEFING_OVERDUE and SITE_REPORT_ISSUES.")
        @Nullable EmployeeRef employee,
        @Schema(description = "Values for the localised text, e.g. {\"startDate\": \"2026-12-21\", \"count\": \"2\"}. "
                + "Never medical details; a sick leave request shows as leaveType SICK only to reviewers who may see it.")
        Map<String, String> params,
        AlertTarget target,
        Instant createdAt,
        @Nullable Instant readAt,
        @Schema(description = "Set when the matter was dealt with (request decided or cancelled, event resolved), by "
                + "anyone.")
        @Nullable Instant resolvedAt) {
}
