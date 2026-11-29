package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;

public record PreferencesResponse(
        @Schema(allowableValues = {"en", "de", "sq"}, example = "de") String language,
        NotificationPreferences notificationPreferences) {
}
