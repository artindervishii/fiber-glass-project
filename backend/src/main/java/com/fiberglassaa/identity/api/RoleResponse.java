package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record RoleResponse(
        UUID id,
        @Schema(example = "SUPERVISOR") String code,
        @Schema(example = "Supervisor") String name,
        @Nullable String description,
        @Schema(description = "System roles cannot be deleted or renamed.") boolean system,
        @Schema(example = "[\"leave.read.team\", \"leave.approve.team\"]") List<String> permissions,
        long version) {
}
