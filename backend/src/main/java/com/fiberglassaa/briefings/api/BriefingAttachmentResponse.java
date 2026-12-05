package com.fiberglassaa.briefings.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;

@Schema(description = "A PDF attached to a briefing.")
public record BriefingAttachmentResponse(
        @Schema(description = "Pass it as attachmentDocumentId.") UUID documentId,
        @Schema(example = "Unterweisung-2026.pdf") String fileName,
        @Schema(example = "482113") long sizeBytes) {
}
