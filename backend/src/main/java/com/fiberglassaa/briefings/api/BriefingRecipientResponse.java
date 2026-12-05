package com.fiberglassaa.briefings.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

public record BriefingRecipientResponse(
        EmployeeRef employee,
        @Schema(description = "The employee's current team.") @Nullable IdName team,
        BriefingRecipientStatus status,
        boolean overdue,
        @Nullable Instant confirmedAt,
        @Schema(description = "Confirmation tries, wrong answers included.", example = "1") int attempts) {
}
