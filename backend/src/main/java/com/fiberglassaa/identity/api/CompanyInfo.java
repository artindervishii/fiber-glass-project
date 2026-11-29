package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import org.jspecify.annotations.Nullable;

public record CompanyInfo(
        @Schema(example = "fiberglass-aa GmbH") String name,
        @Schema(example = "Leipzig") @Nullable String city,
        @Schema(example = "+49 341 9876543") @Nullable String supportPhone,
        @Schema(example = "support@example.com") @Nullable String supportEmail) {
}
