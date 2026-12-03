package com.fiberglassaa.reports.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.jspecify.annotations.Nullable;

public record ReportExportRequest(
        @NotNull ReportKey report,
        @NotNull ReportFormat format,
        @NotNull @Valid ReportParameters parameters,
        @Schema(description = "Column keys of the report to write, in this order; absent means all columns.")
        @Nullable @Size(min = 1, max = 60) List<String> columns,
        @Schema(description = "Adds a totals row per employee (reports with one row per employee and day or week) "
                + "and one for everyone at the end; minutes and days are summed. Default false.")
        @Nullable Boolean includeTotals) {
}
