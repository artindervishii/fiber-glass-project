package com.fiberglassaa.reports.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record ReportExportRequest(
        @NotNull ReportKey report,
        @NotNull ReportFormat format,
        @NotNull @Valid ReportParameters parameters) {
}
