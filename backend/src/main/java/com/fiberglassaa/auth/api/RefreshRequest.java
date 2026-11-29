package com.fiberglassaa.auth.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RefreshRequest(
        @Schema(description = "Refresh token from the last login or refresh. It is single-use.")
        @NotBlank @Size(max = 200) String refreshToken,
        @Schema(description = "Must match the device the token was issued to.", example = "c8a7f0de-3b55-4b8e-9d0e-0a8b7f3c1d22")
        @NotBlank @Size(max = 100) String deviceId) {
}
