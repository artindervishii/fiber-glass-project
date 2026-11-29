package com.fiberglassaa.notifications.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Where tapping the notification leads.")
public record NotificationTarget(
        TargetScreen screen,
        @Schema(description = "Leave request, correction or announcement ID.") @Nullable UUID id,
        @Schema(description = "For DAY.") @Nullable LocalDate date) {
}
