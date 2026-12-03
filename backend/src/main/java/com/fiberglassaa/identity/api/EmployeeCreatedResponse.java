package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import org.jspecify.annotations.Nullable;

public record EmployeeCreatedResponse(
        EmployeeResponse employee,
        @Schema(description = "onboarding ONE_TIME_PASSWORD (the default) only. Shown once. The employee must change "
                + "it at first login.", example = "K7m-2pQx-9tRw")
        @Nullable String oneTimePassword,
        @Schema(description = "onboarding INVITATION only: the invitation email with the set-password link.")
        @Nullable InvitationResponse invitation) {
}
