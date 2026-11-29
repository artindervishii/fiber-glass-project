package com.fiberglassaa.auth.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "The signed-in user.")
public record AuthUser(
        @Schema(description = "User (account) ID.") UUID id,
        @Schema(description = "Employee ID; absent for accounts without an employee record.") @Nullable UUID employeeId,
        @Schema(example = "Arben Krasniqi") String displayName,
        @Schema(allowableValues = {"en", "de", "sq"}, example = "de") String language) {
}
