package com.fiberglassaa.common.events;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * A time correction request was approved or rejected.
 *
 * @param date                the work day the correction is for (employee time zone)
 * @param decidedByEmployeeId the reviewer's employee record; null when the reviewer has none (e.g. a technical admin)
 */
public record TimeCorrectionDecided(UUID correctionId, UUID employeeId, LocalDate date, Decision decision,
                                    Instant decidedAt, @Nullable UUID decidedByEmployeeId) {
}
