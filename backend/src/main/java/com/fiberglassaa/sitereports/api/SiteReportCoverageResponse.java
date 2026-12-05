package com.fiberglassaa.sitereports.api;

import java.time.LocalDate;
import java.util.List;

/** Job sites that had crew or a report in the range. */
public record SiteReportCoverageResponse(
        LocalDate from,
        LocalDate to,
        List<SiteReportCoverageSite> items) {
}
