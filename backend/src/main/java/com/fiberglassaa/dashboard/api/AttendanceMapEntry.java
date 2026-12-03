package com.fiberglassaa.dashboard.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "One work session of the day with its recorded start and stop locations.")
public record AttendanceMapEntry(
        EmployeeRef employee,
        @Nullable IdName team,
        UUID sessionId,
        LocalDate workDate,
        AttendanceMapState state,
        @Nullable IdName jobSite,
        AttendanceMapPoint start,
        @Schema(description = "Absent while the session is open or for a system stop.") @Nullable AttendanceMapPoint stop,
        @Schema(description = "Minutes worked so far (open sessions) or in total.", example = "312") int workedMinutes,
        @Schema(description = "A start or stop event waits for review.") boolean needsReview) {
}
