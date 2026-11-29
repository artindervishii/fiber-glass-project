package com.fiberglassaa.attendance.api;

import com.fiberglassaa.common.api.JobSiteRef;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.List;
import org.jspecify.annotations.Nullable;

@Schema(description = "Server snapshot of the employee's attendance. Timers are derived from timestamps, not counted.")
public record AttendanceStatusResponse(
        AttendanceState state,
        @Schema(description = "Present while WORKING or ON_BREAK.") @Nullable OpenSession session,
        TodaySummary today,
        WeekSummary week,
        List<AttendanceFlag> flags,
        List<OpenIssue> openIssues,
        @Nullable LastCompletedSession lastCompletedSession,
        @Schema(description = "Job site preselected for the next start (last used or only assignment).")
        @Nullable JobSiteRef suggestedJobSite,
        AttendanceRules policy,
        @Schema(description = "Use to correct the device clock offset.", example = "2026-11-27T10:14:18Z") Instant serverTime) {
}
