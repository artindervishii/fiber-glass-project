package com.fiberglassaa.sitereports.api;

import com.fiberglassaa.common.api.EmployeeRef;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

/** Someone who worked at the job site that day, from attendance (read-only). */
public record SiteReportCrewMember(
        EmployeeRef employee,
        Instant firstStartAt,
        @Schema(description = "Latest clock-out; absent while working or when no clock-out was recorded.")
        @Nullable Instant lastEndAt,
        @Schema(description = "Worked minutes at this job site that day (a missing clock-out counts nothing).",
                example = "465") int workedMinutes,
        @Schema(description = "A session at this job site is still open.") boolean working) {
}
