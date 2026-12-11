package com.fiberglassaa.organization.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

@Schema(description = "Push reminders to clock in and out at the start and end times of each worker's schedule. "
        + "Days without times in the schedule get no reminders.")
public record WorkReminderSettings(
        @Schema(description = "Reminders are sent at all.") @NotNull Boolean enabled,
        @Schema(description = "One follow-up reminder comes this long after the scheduled time if the worker still "
                + "has not clocked in or out.", example = "15") @NotNull @Min(5) @Max(120) Integer followUpMinutes) {
}
