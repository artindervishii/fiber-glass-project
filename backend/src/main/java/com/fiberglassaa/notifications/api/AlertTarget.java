package com.fiberglassaa.notifications.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Where the alert leads in the dashboard.")
public record AlertTarget(
        AlertTargetType type,
        @Schema(description = "Leave request, correction or attendance event ID.") @Nullable UUID id,
        @Schema(description = "EMPLOYEE_DAY: the day; EMPLOYEE_WEEK: the Monday of the week.") @Nullable LocalDate date) {
}
