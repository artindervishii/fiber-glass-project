package com.fiberglassaa.attendance.api;

import java.time.Instant;
import org.jspecify.annotations.Nullable;

public record EventResolution(
        ResolutionDecision decision,
        @Nullable Instant correctedOccurredAt,
        @Nullable String note,
        Instant resolvedAt,
        @Nullable String resolvedByName) {
}
