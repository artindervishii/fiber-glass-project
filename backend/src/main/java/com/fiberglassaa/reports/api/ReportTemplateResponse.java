package com.fiberglassaa.reports.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "One of the caller's saved report templates.")
public record ReportTemplateResponse(
        UUID id,
        String name,
        ReportKey report,
        @Nullable ReportFormat format,
        ReportParameters parameters,
        @Nullable List<String> columns,
        boolean includeTotals,
        Instant createdAt,
        Instant updatedAt,
        long version) {
}
