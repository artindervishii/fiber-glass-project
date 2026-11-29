package com.fiberglassaa.common.events;

import java.time.Instant;
import java.util.UUID;

/** A leave request was approved or rejected. */
public record LeaveRequestDecided(UUID leaveRequestId, UUID employeeId, Decision decision, Instant decidedAt) {
}
