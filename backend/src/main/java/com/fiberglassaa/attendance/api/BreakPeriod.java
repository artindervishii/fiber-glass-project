package com.fiberglassaa.attendance.api;

import java.time.Instant;
import org.jspecify.annotations.Nullable;

public record BreakPeriod(Instant startedAt, @Nullable Instant endedAt) {
}
