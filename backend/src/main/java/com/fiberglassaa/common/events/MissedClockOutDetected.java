package com.fiberglassaa.common.events;

import java.time.LocalDate;
import java.util.UUID;

/** A working session was left open past the end of its day. {@code date} is the session's working day. */
public record MissedClockOutDetected(UUID employeeId, UUID sessionId, LocalDate date) {
}
