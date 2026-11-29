package com.fiberglassaa.identity.api;

import com.fiberglassaa.common.api.Languages;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record PreferencesRequest(
        @Schema(allowableValues = {"en", "de", "sq"}, example = "de") @NotNull @Pattern(regexp = Languages.PATTERN) String language,
        @NotNull @Valid NotificationPreferences notificationPreferences) {
}
