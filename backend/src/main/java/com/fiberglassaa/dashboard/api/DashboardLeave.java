package com.fiberglassaa.dashboard.api;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Employees on approved leave, each on their own current day.")
public record DashboardLeave(
        @Schema(example = "2") int onLeaveToday,
        @Schema(description = "Employees with approved leave on at least one of the next seven days (today "
                + "excluded).", example = "5")
        int onLeaveNext7Days) {
}
