package com.fiberglassaa.common.events;

import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * A reviewer accepted or rejected an attendance event that needed review.
 *
 * @param workDate         the day the event counts toward after the decision, if any
 * @param stopAccepted     a stop (the employee's or the system's) was accepted: the day has its clock-out
 * @param stillNeedsReview events of the employee still waiting for review
 */
public record AttendanceEventResolved(UUID eventId, UUID employeeId, @Nullable LocalDate workDate,
                                      boolean stopAccepted, long stillNeedsReview) {
}
