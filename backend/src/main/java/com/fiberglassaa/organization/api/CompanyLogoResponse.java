package com.fiberglassaa.organization.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;

@Schema(description = "The company logo's details; the image itself is GET /company-settings/logo.")
public record CompanyLogoResponse(
        @Schema(allowableValues = {"image/png", "image/jpeg"}) String contentType,
        @Schema(example = "512") int width,
        @Schema(example = "512") int height,
        @Schema(example = "48211") int sizeBytes,
        Instant updatedAt) {
}
