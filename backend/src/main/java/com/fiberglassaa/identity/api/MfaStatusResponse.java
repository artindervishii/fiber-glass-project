package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

@Schema(description = "Two-step sign-in (authenticator app) of the signed-in account. Applies to dashboard sign-ins.")
public record MfaStatusResponse(
        @Schema(description = "A confirmed authenticator is set up.") boolean enabled,
        @Schema(description = "The company policy requires two-step sign-in for this account.") boolean required,
        @Schema(example = "2026-12-03T08:15:00Z") @Nullable Instant enabledAt,
        @Schema(description = "Unused recovery codes; 0 when two-step sign-in is off.", example = "10")
        int recoveryCodesRemaining) {
}
