package com.fiberglassaa.sitereports.api;

import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** One day of a job site: how many people worked there and the report, if there is one. */
public record SiteReportCoverageDay(
        LocalDate date,
        int crewCount,
        @Nullable UUID reportId,
        @Nullable SiteReportStatus status) {
}
