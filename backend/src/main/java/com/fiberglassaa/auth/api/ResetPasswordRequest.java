package com.fiberglassaa.auth.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@Schema(description = "Sets a new password with the token from a password-reset or invitation email.")
public record ResetPasswordRequest(
        @Schema(description = "The token from the emailed link.") @NotBlank @Size(max = 100) String token,
        @Schema(format = "password") @NotBlank @Size(min = 8, max = 128) String newPassword) {
}
