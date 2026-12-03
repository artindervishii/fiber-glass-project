package com.fiberglassaa.documents.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "One of an employee's documents, metadata only. Readers who may not open the employee's "
        + "documents (documents.medical.read in scope) see that a document exists and when it was added, nothing "
        + "else (restricted).")
public record EmployeeDocumentResponse(
        UUID id,
        DocumentCategory category,
        Instant uploadedAt,
        @Schema(description = "True when the caller sees only that the document exists; it cannot be opened.")
        boolean restricted,
        @Schema(description = "Absent when restricted.", example = "certificate.pdf") @Nullable String fileName,
        @Schema(description = "Absent when restricted.", example = "application/pdf") @Nullable String contentType,
        @Schema(description = "Absent when restricted.", example = "248311") @Nullable Long sizeBytes,
        @Schema(description = "Who added it: the employee (from the app) or HR. Absent when restricted.",
                example = "Katrin Schulz") @Nullable String uploadedBy,
        @Schema(description = "The leave request it is attached to (a certificate's sick leave). Absent when "
                + "restricted or not attached.") @Nullable LinkedLeaveRequest leaveRequest) {
}
