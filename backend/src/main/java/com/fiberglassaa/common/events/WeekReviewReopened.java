package com.fiberglassaa.common.events;

import java.time.LocalDate;
import java.util.UUID;

/**
 * An approved week changed afterwards and needs another review.
 *
 * @param reason {@code CORRECTION_APPROVED} or {@code ATTENDANCE_CHANGED}
 */
public record WeekReviewReopened(UUID employeeId, LocalDate weekStart, String reason) {
}
