package com.fiberglassaa.identity.api;

import com.fiberglassaa.common.security.Scope;
import io.swagger.v3.oas.annotations.media.Schema;
import org.jspecify.annotations.Nullable;

@Schema(description = "A permission the caller holds, collapsed to its widest scope.")
public record EffectivePermission(
        @Schema(description = "Permission code without the scope suffix.", example = "leave.approve") String code,
        @Schema(description = "Whose records it reaches: SELF (own), TEAM (members of supervised teams) or ALL. "
                + "Absent for permissions that are not tied to employee records, e.g. employees.manage.")
        @Nullable Scope scope) {
}
