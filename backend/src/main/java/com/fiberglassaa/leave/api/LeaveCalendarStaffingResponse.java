package com.fiberglassaa.leave.api;

import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.List;
import org.jspecify.annotations.Nullable;

@Schema(description = "Crew on site per team for the leave calendar's crew rows and the Availability view.")
public record LeaveCalendarStaffingResponse(
        LocalDate from,
        LocalDate to,
        @Schema(description = "The company's staffing warning is on.") boolean warningEnabled,
        @Schema(description = "Active teams in the caller's leave scope, by name.") List<Team> teams) {

    public record Team(
            IdName team,
            @Schema(description = "Absent when the team has no minimum crew.", example = "6") @Nullable Integer minCrew,
            @Schema(description = "Active members now.", example = "8") int members,
            @Schema(description = "Days on which a member has pending or approved leave, in date order. On other days "
                    + "every member is on site.") List<Day> days) {
    }

    public record Day(
            LocalDate date,
            @Schema(example = "2") int approvedAbsent,
            @Schema(description = "Members with only a pending request that day.", example = "1") int pendingAbsent,
            @Schema(description = "On site with approved leave taken into account.", example = "6") int onSite,
            @Schema(description = "On site if the pending requests are approved too.", example = "5")
            int onSiteIfPendingApproved,
            boolean belowMinimum,
            boolean belowMinimumIfPendingApproved) {
    }
}
