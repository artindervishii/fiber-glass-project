package com.fiberglassaa.dashboard.api;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Live attendance of the active employees in scope, each on their own current day.")
public record DashboardAttendance(
        @Schema(example = "23") int workingNow,
        @Schema(example = "4") int onBreak,
        @Schema(description = "Scheduled today (schedule target, no public holiday, no approved leave) without any "
                + "session today and none running.", example = "3")
        int notStartedToday) {
}
