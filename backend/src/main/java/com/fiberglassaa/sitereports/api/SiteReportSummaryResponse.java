package com.fiberglassaa.sitereports.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.JobSiteRef;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record SiteReportSummaryResponse(
        UUID id,
        JobSiteRef jobSite,
        @Nullable IdName project,
        LocalDate date,
        SiteReportStatus status,
        EmployeeRef author,
        @Nullable Instant submittedAt,
        int crewCount,
        int crewWorkedMinutes,
        int photoCount,
        boolean hasObstructions,
        boolean hasIncidents,
        @Nullable SiteReportWeather weather) {
}
