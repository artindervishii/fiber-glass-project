package com.fiberglassaa.reports.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.jspecify.annotations.Nullable;

public record ReportPreviewRequest(
        @NotNull ReportKey report,
        @NotNull @Valid ReportParameters parameters,
        @Schema(description = "Column keys of the report to show, in this order; absent means all columns.")
        @Nullable @Size(min = 1, max = 60) List<String> columns) {
}
