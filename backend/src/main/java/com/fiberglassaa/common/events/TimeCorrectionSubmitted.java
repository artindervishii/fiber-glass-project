package com.fiberglassaa.common.events;

import java.time.LocalDate;
import java.util.UUID;

/**
 * An employee submitted a time correction request.
 *
 * @param date   the work day it is for (employee time zone)
 * @param type   the correction type's name
 * @param reason the reason code's name (never the employee's note)
 */
public record TimeCorrectionSubmitted(UUID correctionId, UUID employeeId, LocalDate date, String type,
                                      String reason) {
}
