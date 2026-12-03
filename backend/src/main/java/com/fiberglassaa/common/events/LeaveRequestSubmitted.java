package com.fiberglassaa.common.events;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * An employee submitted a leave request that waits for a decision.
 *
 * @param leaveType   the leave type's code (e.g. ANNUAL, SICK)
 * @param workingDays working days the request covers
 */
public record LeaveRequestSubmitted(UUID leaveRequestId, UUID employeeId, String leaveType, LocalDate startDate,
                                    LocalDate endDate, int workingDays, Instant submittedAt) {
}
