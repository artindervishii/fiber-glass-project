package com.fiberglassaa.leave;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.leave.api.LeaveCalendarStaffingResponse;
import com.fiberglassaa.leave.api.LeaveRequestStaffingResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1)
@Tag(name = "Leave management")
public class LeaveStaffingController {

    private final LeaveStaffingService staffing;

    LeaveStaffingController(LeaveStaffingService staffing) {
        this.staffing = staffing;
    }

    @GetMapping("/leave-requests/{leaveRequestId}/staffing")
    @Operation(summary = "Staffing conflict of a leave request",
            description = "The requester's team on each day of the request if it were approved, against the team's "
                    + "minimum crew. Needs leave.read for the employee.")
    public LeaveRequestStaffingResponse getLeaveRequestStaffing(@PathVariable UUID leaveRequestId) {
        return staffing.ofRequest(leaveRequestId);
    }

    @GetMapping("/leave-calendar/staffing")
    @Operation(summary = "Crew on site per team",
            description = "For the leave calendar's crew rows and Availability: per active team in the caller's "
                    + "leave scope (supervised teams, or all with leave.read.all), the days on which members are away. "
                    + "Period up to " + LeaveCalendarViewService.MAX_PERIOD_DAYS + " days (fieldErrors to: INVALID, "
                    + "TOO_LARGE).")
    public LeaveCalendarStaffingResponse getLeaveCalendarStaffing(
            @Parameter(example = "2026-12-01") @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @Parameter(example = "2026-12-31") @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) @Nullable UUID teamId) {
        return staffing.ofCalendar(from, to, teamId);
    }
}
