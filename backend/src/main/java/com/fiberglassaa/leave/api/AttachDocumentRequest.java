package com.fiberglassaa.leave.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record AttachDocumentRequest(
        @Schema(description = "A document of mine uploaded with POST /me/documents.") @NotNull UUID documentId) {
}
