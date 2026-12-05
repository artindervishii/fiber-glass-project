package com.fiberglassaa.qualifications.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record QualificationResponse(
        UUID id,
        EmployeeRef employee,
        @Schema(description = "The qualification type.") IdName type,
        LocalDate issuedOn,
        @Nullable LocalDate expiresOn,
        QualificationStatus status,
        @Schema(description = "Days from the employee's today to expiresOn; negative when expired, absent without "
                + "expiresOn.", example = "42")
        @Nullable Integer daysUntilExpiry,
        @Nullable String certificateNumber,
        @Nullable String issuer,
        @Nullable String notes,
        @Schema(description = "The certificate; open it with GET /documents/{documentId}/content.")
        @Nullable UUID documentId,
        Instant createdAt,
        Instant updatedAt,
        long version) {
}
