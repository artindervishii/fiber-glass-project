package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

@Schema(description = "Issues a new temporary password; without one in the request the server generates it.")
public record ResetEmployeePasswordRequest(
        @Schema(format = "password", description = "A temporary password chosen by the administrator. The password "
                + "rules apply (GET /auth/password/policy): fieldErrors[temporaryPassword] TOO_SHORT, TOO_LONG or "
                + "INVALID (easily guessed).")
        @Nullable @Size(max = 128) String temporaryPassword) {
}
