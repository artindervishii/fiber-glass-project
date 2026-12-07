package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

public record PasswordResetResponse(
        @Schema(description = "The generated temporary password, shown once; absent when the administrator chose it. "
                + "All sessions of the employee are revoked; they must change it at their next sign-in.",
                example = "K7mP-2qXw-9tRa")
        @Nullable String oneTimePassword,
        @Schema(description = "When the temporary password stops working (Settings › Security, "
                + "temporaryPasswordHours).", example = "2026-12-10T08:00:00Z")
        Instant expiresAt) {
}
