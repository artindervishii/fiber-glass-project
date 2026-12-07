package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

public record EmployeeCreatedResponse(
        EmployeeResponse employee,
        @Schema(description = "onboarding ONE_TIME_PASSWORD with a generated password only. Shown once. The employee "
                + "must change it at first login.", example = "K7mP-2qXw-9tRa")
        @Nullable String oneTimePassword,
        @Schema(description = "onboarding ONE_TIME_PASSWORD only: when the temporary password stops working.")
        @Nullable Instant temporaryPasswordExpiresAt,
        @Schema(description = "onboarding INVITATION only: the invitation email with the set-password link.")
        @Nullable InvitationResponse invitation) {
}
