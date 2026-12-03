package com.fiberglassaa.leave.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

public record LeaveDecisionRequest(
        @Schema(description = "Message to the employee.") @Nullable @Size(max = 500) String response,
        @Schema(description = "Approving only: why the request is approved although the team would fall below its "
                + "minimum crew (see GET /leave-requests/{id}/staffing). Required then while the company's staffing "
                + "warning is on (fieldErrors[overrideReason] REQUIRED). Kept in the audit log; not shown to the "
                + "employee.") @Nullable @Size(max = 500) String overrideReason) {
}
