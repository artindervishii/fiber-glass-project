package com.fiberglassaa.dashboard.api;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Daily site reports, by the company's calendar day (all job sites; teamId doesn't apply).")
public record DashboardSiteReports(
        @Schema(description = "Job sites with crew yesterday but no submitted report for that day.", example = "2")
        int missingYesterday,
        @Schema(description = "Reports submitted today.", example = "5")
        int submittedToday) {
}
