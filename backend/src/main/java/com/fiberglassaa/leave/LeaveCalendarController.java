package com.fiberglassaa.leave;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.leave.api.LeaveCalendarResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1)
@Tag(name = "Leave management")
public class LeaveCalendarController {

    private final LeaveCalendarViewService calendar;

    public LeaveCalendarController(LeaveCalendarViewService calendar) {
        this.calendar = calendar;
    }

    @GetMapping("/leave-calendar")
    @Operation(summary = "Leave calendar of the employees in scope",
            description = "Employees whose leave the caller may read (leave.read.team/all; FORBIDDEN otherwise), "
                    + "employed during the period, with their pending and approved leave days and the public holidays "
                    + "of their regions. Leave types are shown as stored (SICK included) because leave.read already "
                    + "shows them; no documents. Period up to " + LeaveCalendarViewService.MAX_PERIOD_DAYS
                    + " days (fieldErrors to: INVALID, TOO_LARGE). Sort: lastName, firstName, employeeNumber.")
    public LeaveCalendarResponse getLeaveCalendar(
            @Parameter(example = "2026-12-01") @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @Parameter(example = "2026-12-31") @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) @Nullable UUID teamId,
            @Parameter(description = "Matches name, employee number or email.")
            @RequestParam(required = false) @Nullable String search,
            @RequestParam(required = false) @Nullable Boolean active,
            @ParameterObject Pageable pageable) {
        return calendar.calendar(from, to, teamId, search, active, pageable);
    }
}
