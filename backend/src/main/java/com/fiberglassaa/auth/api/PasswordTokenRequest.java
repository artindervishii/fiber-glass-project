package com.fiberglassaa.auth.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PasswordTokenRequest(
        @Schema(description = "The token from the emailed link.") @NotBlank @Size(max = 100) String token) {
}
