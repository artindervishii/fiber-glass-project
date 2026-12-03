package com.fiberglassaa.common.events;

import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * A supervisor asked the employee about their ISO week. {@code questionId} identifies this question (several may be
 * asked about one week); {@code message} is shown to the employee in the app only, never in a push.
 */
public record WeekClarificationRequested(UUID questionId, UUID employeeId, LocalDate weekStart, String message,
                                         @Nullable UUID reviewerUserId) {
}
