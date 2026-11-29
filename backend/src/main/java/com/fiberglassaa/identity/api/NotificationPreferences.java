package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

@Schema(description = "Which notifications the employee wants (Profile · Notification preferences).")
public record NotificationPreferences(
        @Schema(description = "Leave decisions: approved or rejected requests.") @NotNull Boolean leaveUpdates,
        @Schema(description = "Correction decisions: changes to recorded hours.") @NotNull Boolean correctionUpdates,
        @Schema(description = "Clock-out reminder when the timer still runs after the daily limit.") @NotNull Boolean clockOutReminders,
        @Schema(description = "Company news: briefings, announcements and team updates.") @NotNull Boolean companyNews,
        @Schema(description = "When an attendance entry cannot be sent.") @NotNull Boolean syncProblems,
        @NotNull @Valid QuietHours quietHours) {
}
