package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "The employee's supervisor (first supervisor of their team).")
public record SupervisorRef(
        @Schema(description = "Employee ID of the supervisor.") UUID id,
        @Schema(example = "Jonas Weber") String name,
        @Schema(example = "+49 341 1234567") @Nullable String phone) {
}
