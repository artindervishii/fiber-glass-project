package com.fiberglassaa.organization.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

@Schema(description = "Sign-in security of the dashboard.")
public record SecurityPolicySettings(
        @Schema(description = "Who must set up two-step sign-in (authenticator app) for dashboard sign-ins.")
        @NotNull MfaRequirement mfaRequirement) {
}
