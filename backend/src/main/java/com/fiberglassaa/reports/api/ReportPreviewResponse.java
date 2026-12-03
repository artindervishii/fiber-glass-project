package com.fiberglassaa.reports.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;
import org.jspecify.annotations.Nullable;

@Schema(description = "The first rows of a report, exactly as the files will hold them.")
public record ReportPreviewResponse(
        ReportKey report,
        List<ReportColumn> columns,
        @Schema(description = "Rows of cells in column order: strings, numbers, booleans; null for an empty cell.")
        List<List<@Nullable Object>> rows,
        @Schema(description = "True when the report has more rows than shown.") boolean truncated,
        @Schema(description = "Rows of the whole report, when known without running it in full.", example = "57")
        @Nullable Long totalRows) {
}
