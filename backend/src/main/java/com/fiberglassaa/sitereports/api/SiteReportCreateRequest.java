package com.fiberglassaa.sitereports.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.UUID;

public record SiteReportCreateRequest(
        @NotNull UUID jobSiteId,
        @Schema(description = "Today or up to 7 days back, in the author's time zone.") @NotNull LocalDate date) {
}
