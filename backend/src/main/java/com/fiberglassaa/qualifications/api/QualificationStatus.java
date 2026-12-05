package com.fiberglassaa.qualifications.api;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * Derived from the expiry date, the type's reminder lead time and the employee's today; never stored. Without an
 * expiry date a qualification is always VALID.
 */
@Schema(description = "VALID; EXPIRING_SOON from expiresOn minus the type's reminderDays; EXPIRED after expiresOn.")
public enum QualificationStatus {
    VALID,
    EXPIRING_SOON,
    EXPIRED
}
