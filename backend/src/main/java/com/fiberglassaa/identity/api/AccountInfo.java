package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Login account of an employee.")
public record AccountInfo(
        UUID userId,
        @Schema(description = "Login email; employees can also log in with their employee number.") @Nullable String loginEmail,
        AccountStatus status,
        @Schema(description = "Set while a temporary lock after failed logins is active.") @Nullable Instant lockedUntil,
        boolean mustChangePassword,
        @Schema(description = "How far the account is set up: whether the employee can sign in, and what to offer next.")
        AccountSetupState setupState,
        @Schema(description = "While a temporary password waits to be changed: when it stops working.")
        @Nullable Instant temporaryPasswordExpiresAt,
        @Nullable Instant lastLoginAt,
        @Schema(description = "Two-step sign-in (authenticator app) is set up.") boolean mfaEnabled,
        @Schema(description = "The latest activation link, for accounts created or re-invited with one.")
        @Nullable InvitationResponse invitation) {
}
