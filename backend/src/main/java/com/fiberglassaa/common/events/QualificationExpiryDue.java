package com.fiberglassaa.common.events;

import java.time.LocalDate;
import java.util.UUID;

/**
 * A qualification record became EXPIRING_SOON ({@code expired} false) or EXPIRED: the employee is notified and holders
 * of qualifications.manage get a dashboard alert.
 */
public record QualificationExpiryDue(UUID qualificationId, UUID employeeId, String typeName, LocalDate expiresOn,
                                     boolean expired) {
}
