package com.fiberglassaa.leave.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

public record LeaveDecisionRequest(
        @Schema(description = "Message to the employee.") @Nullable @Size(max = 500) String response) {
}
