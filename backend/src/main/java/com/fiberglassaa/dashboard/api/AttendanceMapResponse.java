package com.fiberglassaa.dashboard.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

@Schema(description = "The day's recorded start/stop locations in the caller's scope. Only what was recorded at "
        + "WORK_START and WORK_STOP: there is no continuous tracking.")
public record AttendanceMapResponse(
        LocalDate date,
        Instant generatedAt,
        List<AttendanceMapEntry> items,
        List<AttendanceMapJobSite> jobSites) {
}
