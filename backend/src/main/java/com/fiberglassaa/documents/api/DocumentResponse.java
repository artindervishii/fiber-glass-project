package com.fiberglassaa.documents.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.UUID;

@Schema(description = "Metadata of an uploaded document. Content only via GET /documents/{id}/content.")
public record DocumentResponse(
        UUID id,
        @Schema(example = "certificate.pdf") String fileName,
        @Schema(example = "application/pdf") String contentType,
        @Schema(example = "248311") long sizeBytes,
        DocumentCategory category,
        Instant uploadedAt) {
}
