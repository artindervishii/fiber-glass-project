package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import java.util.List;

public record AssignRolesRequest(
        @Schema(description = "Full set of role codes for the account.", example = "[\"EMPLOYEE\", \"SUPERVISOR\"]")
        @NotEmpty List<@NotBlank String> roles) {
}
