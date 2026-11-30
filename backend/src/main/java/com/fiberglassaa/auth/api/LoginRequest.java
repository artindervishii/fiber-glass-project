package com.fiberglassaa.auth.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

public record LoginRequest(
        @Schema(description = "Employee number or email address (case-insensitive).", example = "FG-1042")
        @NotBlank @Size(max = 254) String login,
        @Schema(format = "password", example = "correct horse battery")
        @NotBlank @Size(max = 128) String password,
        @Schema(description = "Stable ID the app generates once per installation.", example = "c8a7f0de-3b55-4b8e-9d0e-0a8b7f3c1d22")
        @NotBlank @Size(max = 100) String deviceId,
        @Schema(description = "Human-readable device name, shown in session lists.", example = "Pixel 8")
        @Nullable @Size(max = 200) String deviceName,
        @Schema(description = "MOBILE (default when absent) or WEB for a browser session through the dashboard "
                + "server. WEB sessions get shorter token lifetimes; refreshes keep the type.")
        @Nullable ClientType clientType) {

    /** The client type, MOBILE when the field is absent. */
    public ClientType effectiveClientType() {
        return clientType == null ? ClientType.MOBILE : clientType;
    }
}
