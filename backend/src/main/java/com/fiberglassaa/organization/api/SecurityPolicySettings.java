package com.fiberglassaa.organization.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import org.jspecify.annotations.Nullable;

@Schema(description = "Sign-in security. In a change, an absent number keeps its current value; responses always "
        + "carry every field.")
public record SecurityPolicySettings(
        @Schema(description = "Who must set up two-step sign-in (authenticator app) for dashboard sign-ins.")
        @NotNull MfaRequirement mfaRequirement,
        @Schema(description = "Shortest new password, for the dashboard and the mobile app.", example = "12")
        @Nullable @Min(8) @Max(128) Integer passwordMinLength,
        @Schema(description = "Failed sign-ins of one login (employee number or email) before it is locked.",
                example = "5")
        @Nullable @Min(3) @Max(20) Integer lockoutAttempts,
        @Schema(description = "How long the lock lasts; it ends by itself.", example = "15")
        @Nullable @Min(1) @Max(1440) Integer lockoutMinutes,
        @Schema(description = "Dashboard sessions only: each refresh is valid this long, so a session idle for longer "
                + "cannot be refreshed (AUTH_REFRESH_INVALID) and the user signs in again. At least one access-token "
                + "lifetime (15 min). Default 720 (12 h).", example = "720")
        @Nullable @Min(15) @Max(720) Integer webIdleTimeoutMinutes,
        @Schema(description = "How long a temporary password from an administrator works, in hours. Signing in "
                + "with it afterwards answers AUTH_TEMPORARY_PASSWORD_EXPIRED. Default 72.", example = "72")
        @Nullable @Min(1) @Max(720) Integer temporaryPasswordHours,
        @Schema(description = "How long an activation (invitation) link works, in hours. Default 168 (7 days).",
                example = "168")
        @Nullable @Min(1) @Max(720) Integer invitationValidityHours) {
}
