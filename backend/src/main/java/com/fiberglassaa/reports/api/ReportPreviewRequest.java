package com.fiberglassaa.reports.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record ReportPreviewRequest(
        @NotNull ReportKey report,
        @NotNull @Valid ReportParameters parameters) {
}
