package com.fiberglassaa.common.events;

import java.time.Instant;
import java.util.UUID;

/** An employee cancelled their own leave request (pending or approved). */
public record LeaveRequestCancelled(UUID leaveRequestId, UUID employeeId, Instant cancelledAt) {
}
