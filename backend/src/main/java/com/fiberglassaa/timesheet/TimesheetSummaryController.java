package com.fiberglassaa.timesheet;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.timesheet.api.TimesheetSummaryRow;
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
@RequestMapping(ApiPaths.V1 + "/timesheets")
@Tag(name = "Timesheets")
public class TimesheetSummaryController {

    private final TimesheetSummaryService summaries;

    TimesheetSummaryController(TimesheetSummaryService summaries) {
        this.summaries = summaries;
    }

    @GetMapping("/summary")
    @Operation(summary = "Hours of many employees for a period",
            description = "One row per employee whose hours the caller may read (timesheets.read.team/all; FORBIDDEN "
                    + "otherwise), employed during the period. The figures equal the employee's week/month views for "
                    + "the same days. Period up to " + TimesheetSummaryService.MAX_PERIOD_DAYS + " days (fieldErrors "
                    + "to: INVALID, TOO_LARGE). Sort: lastName, firstName, employeeNumber.")
    public PageResponse<TimesheetSummaryRow> getTimesheetSummary(
            @Parameter(example = "2026-11-01") @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @Parameter(example = "2026-11-30") @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) @Nullable UUID teamId,
            @Parameter(description = "FORBIDDEN when the employee is outside the caller's scope.")
            @RequestParam(required = false) @Nullable UUID employeeId,
            @Parameter(description = "Matches name, employee number or email.")
            @RequestParam(required = false) @Nullable String search,
            @RequestParam(required = false) @Nullable Boolean active,
            @ParameterObject Pageable pageable) {
        return summaries.summary(new TimesheetSummaryFilter(from, to, teamId, employeeId, search, active), pageable);
    }
}
