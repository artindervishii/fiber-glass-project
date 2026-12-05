package com.fiberglassaa.sitereports.api;

import com.fiberglassaa.common.api.EmployeeRef;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record SiteReportPhotoResponse(
        UUID id,
        @Nullable String caption,
        @Schema(example = "image/jpeg") String contentType,
        long sizeBytes,
        Instant uploadedAt,
        EmployeeRef uploadedBy) {
}
