package com.fiberglassaa.leave.api;

import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.List;
import org.jspecify.annotations.Nullable;

@Schema(description = "The requester's team on the days of the request if it were approved. Members with approved "
        + "leave are away; other pending requests are not counted. Without a team or a minimum crew there is no "
        + "conflict.")
public record LeaveRequestStaffingResponse(
        @Schema(description = "Absent when the employee is in no active team.") @Nullable IdName team,
        @Schema(description = "Absent when the team has no minimum crew.", example = "6") @Nullable Integer minCrew,
        @Schema(description = "Active members of the team now.", example = "8") int members,
        @Schema(description = "The company's staffing warning is on: approving with a conflict needs overrideReason.")
        boolean warningEnabled,
        @Schema(description = "On at least one day the team would be below its minimum crew.") boolean conflict,
        @Schema(description = "The request's leave days, in date order.") List<Day> days) {

    public record Day(
            LocalDate date,
            @Schema(description = "On site if the request is approved.", example = "5") int onSite,
            @Schema(description = "On site without this request.", example = "6") int onSiteWithoutRequest,
            boolean belowMinimum) {
    }
}
