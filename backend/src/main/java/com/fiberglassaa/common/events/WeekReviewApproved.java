package com.fiberglassaa.common.events;

import java.time.LocalDate;
import java.util.UUID;

/** A supervisor approved an employee's ISO week starting {@code weekStart}. */
public record WeekReviewApproved(UUID employeeId, LocalDate weekStart) {
}
