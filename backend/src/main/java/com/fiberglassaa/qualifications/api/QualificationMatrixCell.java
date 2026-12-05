package com.fiberglassaa.qualifications.api;

import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** The employee's record of one type with the latest expiry (no expiry counts as latest). */
public record QualificationMatrixCell(
        UUID typeId,
        QualificationStatus status,
        @Nullable LocalDate expiresOn,
        UUID qualificationId) {
}
