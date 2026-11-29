package com.fiberglassaa.auth.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChangePasswordRequest(
        @Schema(format = "password") @NotBlank @Size(max = 128) String currentPassword,
        @Schema(format = "password", description = "8 to 128 characters, different from the current one.")
        @NotBlank @Size(min = 8, max = 128) String newPassword) {
}
