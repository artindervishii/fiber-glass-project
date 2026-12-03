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
        @Schema(description = "Dashboard sessions only: without a request for this long the next refresh fails "
                + "(AUTH_REFRESH_INVALID) and the user signs in again. The session ends at the latest one access-token "
                + "lifetime (15 min) later.", example = "30")
        @Nullable @Min(5) @Max(720) Integer webIdleTimeoutMinutes) {
}
