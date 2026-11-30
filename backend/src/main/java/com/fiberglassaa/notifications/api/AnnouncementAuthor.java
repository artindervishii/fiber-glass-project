package com.fiberglassaa.notifications.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Who published an announcement.")
public record AnnouncementAuthor(
        UUID userId,
        @Schema(description = "Absent for accounts without an employee record.") @Nullable UUID employeeId,
        @Schema(example = "Markus Vogel") @Nullable String name,
        @Schema(example = "Site Supervisor") @Nullable String jobTitle) {
}
