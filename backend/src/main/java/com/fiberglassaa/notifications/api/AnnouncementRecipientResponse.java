package com.fiberglassaa.notifications.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

@Schema(description = "One recipient's delivery and read status.")
public record AnnouncementRecipientResponse(
        EmployeeRef employee,
        @Schema(description = "The employee's current team.") @Nullable IdName team,
        AnnouncementRecipientStatus status,
        @Nullable Instant readAt,
        @Nullable Instant confirmedAt,
        @Schema(description = "When the employee's app last reached the server, if known (\"last sync\").")
        @Nullable Instant lastAppContactAt) {
}
