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
        @Schema(description = "Rows of the whole report.", example = "57")
        @Nullable Long totalRows,
        ReportSummary summary,
        @Schema(description = "MONTHLY_TIMESHEETS and PAYROLL_PREPARATION: the weeks of the period with their review "
                + "status and whether the approval option includes them.")
        @Nullable ReportApprovalWeeks approvalWeeks) {
}
