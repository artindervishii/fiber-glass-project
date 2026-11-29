package com.fiberglassaa.notifications.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

public record RegisterDeviceRequest(
        @NotNull DevicePlatform platform,
        @Schema(description = "Expo push token; omit while notification permission is not granted.", example = "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]")
        @Nullable @Size(max = 255) String pushToken,
        @Schema(example = "1.0.0") @NotBlank @Size(max = 30) String appVersion) {
}
