package com.fiberglassaa.qualifications.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "A qualification record of an employee.")
public record QualificationRequest(
        @Schema(description = "An active type for new records; an update may keep a type that was deactivated since.")
        @NotNull UUID typeId,
        @NotNull LocalDate issuedOn,
        @Schema(description = "On or after issuedOn. Absent: the qualification does not expire.") @Nullable LocalDate expiresOn,
        @Schema(example = "EH-2026-0412") @Nullable @Size(max = 80) String certificateNumber,
        @Schema(example = "DRK Kreisverband Leipzig") @Nullable @Size(max = 120) String issuer,
        @Nullable @Size(max = 1000) String notes,
        @Schema(description = "The certificate: a document of this employee with category QUALIFICATION, uploaded "
                + "first through POST /employees/{employeeId}/documents.")
        @Nullable UUID documentId,
        @Schema(description = "Required when updating: the version this edit is based on.") @Nullable Long version) {
}
