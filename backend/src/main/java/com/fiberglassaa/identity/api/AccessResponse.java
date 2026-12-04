package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "What the signed-in account may do. Only for showing or hiding UI: the server checks every "
        + "request itself.")
public record AccessResponse(
        UUID userId,
        @Schema(description = "Absent for accounts without an employee record.") @Nullable UUID employeeId,
        @Schema(example = "[\"EMPLOYEE\", \"SUPERVISOR\"]") List<String> roles,
        @Schema(description = "Sorted by code.") List<EffectivePermission> permissions,
        @Schema(description = "True when the account holds an administration permission or may read or review "
                + "other employees' records (TEAM or ALL scope).")
        boolean canUseDashboard,
        @Schema(description = "Present when canUseDashboard is true.") @Nullable AccessPolicies policies) {
}
