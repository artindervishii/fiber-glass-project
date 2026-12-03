package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import java.util.List;
import org.jspecify.annotations.Nullable;

public record AssignRolesRequest(
        @Schema(description = "Full set of role codes for the account.", example = "[\"EMPLOYEE\", \"SUPERVISOR\"]")
        @NotEmpty List<@NotBlank String> roles,
        @Schema(description = "The employee's version as read. When sent, CONFLICT if the employee was changed in "
                + "the meantime; a role change counts as a change of the employee.") @Nullable Long version) {
}
