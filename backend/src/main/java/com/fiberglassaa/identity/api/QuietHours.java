package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

@Schema(description = "Mutes pushes in this local-time window. Timer reminders still come through.")
public record QuietHours(
        @NotNull Boolean enabled,
        @Schema(pattern = "^([01]\\d|2[0-3]):[0-5]\\d$", example = "20:00") @NotNull @Pattern(regexp = QuietHours.TIME) String start,
        @Schema(pattern = "^([01]\\d|2[0-3]):[0-5]\\d$", example = "05:30") @NotNull @Pattern(regexp = QuietHours.TIME) String end) {

    static final String TIME = "^([01]\\d|2[0-3]):[0-5]\\d$";
}
