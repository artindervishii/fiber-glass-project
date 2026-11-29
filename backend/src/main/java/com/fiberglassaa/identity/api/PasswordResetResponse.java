package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;

public record PasswordResetResponse(
        @Schema(description = "Shown once. All sessions of the employee are revoked; they must change it at next login.",
                example = "K7m-2pQx-9tRw")
        String oneTimePassword) {
}
