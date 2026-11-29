package com.fiberglassaa.attendance.api;

import org.jspecify.annotations.Nullable;

public record LocationResponse(
        LocationStatus status,
        @Nullable Double latitude,
        @Nullable Double longitude,
        @Nullable Double accuracyMeters,
        @Nullable String address) {
}
