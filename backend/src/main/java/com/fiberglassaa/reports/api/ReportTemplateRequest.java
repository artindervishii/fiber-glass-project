package com.fiberglassaa.reports.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.jspecify.annotations.Nullable;

@Schema(description = "A saved report configuration (\"Save as template\"): report, filters, columns, format and totals.")
public record ReportTemplateRequest(
        @Schema(example = "Payroll November") @NotBlank @Size(max = 100) String name,
        @NotNull ReportKey report,
        @Schema(description = "The format the dashboard preselects.") @Nullable ReportFormat format,
        @NotNull @Valid ReportParameters parameters,
        @Schema(description = "Column keys in file order; absent means all columns.")
        @Nullable @Size(min = 1, max = 60) List<String> columns,
        @Nullable Boolean includeTotals,
        @Schema(description = "Updates only: the version read; a stale version answers CONFLICT.") @Nullable Long version) {
}
