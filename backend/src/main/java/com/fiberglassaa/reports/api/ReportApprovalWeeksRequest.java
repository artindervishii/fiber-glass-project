package com.fiberglassaa.reports.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record ReportApprovalWeeksRequest(
        @Schema(description = "MONTHLY_TIMESHEETS or PAYROLL_PREPARATION: the reports with an approval option.")
        @NotNull ReportKey report,
        @NotNull @Valid ReportParameters parameters) {
}
