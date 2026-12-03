package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;

@Schema(description = "What a valid set-password link is for, so the page can greet the person before they choose "
        + "a password.")
public record PasswordTokenInfoResponse(
        PasswordTokenPurpose purpose,
        @Schema(example = "2026-12-03T10:00:00Z") Instant expiresAt,
        @Schema(description = "The account holder's own name.", example = "Anna Weber") String displayName,
        @Schema(description = "What to sign in with afterwards (email, or the employee number).",
                example = "anna.weber@example.com")
        String login,
        @Schema(description = "Shortest password the form accepts.", example = "12") int passwordMinLength) {
}
