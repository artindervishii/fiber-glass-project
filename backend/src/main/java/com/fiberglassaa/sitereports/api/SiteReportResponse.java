package com.fiberglassaa.sitereports.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.JobSiteRef;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** A daily site report with its crew from attendance. */
public record SiteReportResponse(
        UUID id,
        JobSiteRef jobSite,
        @Nullable IdName project,
        LocalDate date,
        SiteReportStatus status,
        @Schema(description = "Who created the report.") EmployeeRef author,
        @Nullable EmployeeRef submittedBy,
        @Nullable Instant submittedAt,
        @Nullable SiteReportWeather weather,
        @Nullable String workPerformed,
        List<SiteReportQuantity> quantities,
        @Nullable String obstructions,
        @Nullable String incidents,
        @Nullable String notes,
        List<SiteReportCrewMember> crew,
        @Schema(example = "1860") int crewWorkedMinutes,
        List<SiteReportPhotoResponse> photos,
        @Nullable Instant reopenedAt,
        @Nullable EmployeeRef reopenedBy,
        Instant updatedAt,
        long version) {
}
