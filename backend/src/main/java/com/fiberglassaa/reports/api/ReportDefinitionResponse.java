package com.fiberglassaa.reports.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.List;
import org.jspecify.annotations.Nullable;

@Schema(description = "A report of the catalog that the caller may run.")
public record ReportDefinitionResponse(
        ReportKey key,
        ReportCategory category,
        List<ReportFormat> formats,
        List<ReportParameterDefinition> parameters,
        List<ReportColumn> columns,
        @Schema(description = "Longest from–to period in days, for period reports.", example = "92")
        @Nullable Integer maxPeriodDays,
        @Schema(description = "Rows a preview shows at most.", example = "50") int previewRowLimit,
        @Schema(description = "When the caller last started an export of this report.")
        @Nullable Instant lastExportedAt) {
}
