package com.fiberglassaa.qualifications;

import com.fiberglassaa.qualifications.api.QualificationStatus;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import org.jspecify.annotations.Nullable;

/**
 * The derived status of a qualification on a day: EXPIRED after the expiry date, EXPIRING_SOON from
 * {@code reminderDays} days before it (including the expiry day itself), VALID otherwise and always without an
 * expiry date. "Today" is the employee's own calendar day.
 */
final class QualificationStatusCalculator {

    private QualificationStatusCalculator() {
    }

    static QualificationStatus status(@Nullable LocalDate expiresOn, int reminderDays, LocalDate today) {
        if (expiresOn == null) {
            return QualificationStatus.VALID;
        }
        if (today.isAfter(expiresOn)) {
            return QualificationStatus.EXPIRED;
        }
        if (!today.isBefore(expiresOn.minusDays(reminderDays))) {
            return QualificationStatus.EXPIRING_SOON;
        }
        return QualificationStatus.VALID;
    }

    /** Days from today to the expiry date (negative once expired), or null without one. */
    static @Nullable Integer daysUntilExpiry(@Nullable LocalDate expiresOn, LocalDate today) {
        return expiresOn == null ? null : Math.toIntExact(ChronoUnit.DAYS.between(today, expiresOn));
    }

    /** Ordering weight for lists that show problems first: expired, expiring soon, valid. */
    static int urgency(QualificationStatus status) {
        return switch (status) {
            case EXPIRED -> 0;
            case EXPIRING_SOON -> 1;
            case VALID -> 2;
        };
    }
}
