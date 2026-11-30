package com.fiberglassaa.timesheet;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.timesheet.api.TimesheetDayResponse;
import com.fiberglassaa.timesheet.api.TimesheetMonthResponse;
import com.fiberglassaa.timesheet.api.TimesheetWeekResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1)
@Tag(name = "Timesheets", description = "Working hours computed by the server. Others' hours need timesheets.read.team/all.")
public class TimesheetController {

    private static final String MONTH_PATTERN = "^\\d{4}-(0[1-9]|1[0-2])$";

    private final TimesheetService timesheets;

    TimesheetController(TimesheetService timesheets) {
        this.timesheets = timesheets;
    }

    @GetMapping("/me/timesheets/week")
    @Operation(summary = "My week (ISO week containing the date)")
    public TimesheetWeekResponse getMyTimesheetWeek(
            @Parameter(example = "2026-11-27") @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return timesheets.myWeek(date);
    }

    @GetMapping("/me/timesheets/month")
    @Operation(summary = "My month")
    public TimesheetMonthResponse getMyTimesheetMonth(
            @Parameter(example = "2026-11") @RequestParam @Pattern(regexp = MONTH_PATTERN) String month) {
        return timesheets.myMonth(month);
    }

    @GetMapping("/me/timesheets/days/{date}")
    @Operation(summary = "My day with sessions, breaks and locations")
    public TimesheetDayResponse getMyTimesheetDay(@PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return timesheets.myDay(date);
    }

    @GetMapping("/employees/{employeeId}/timesheets/week")
    @Operation(summary = "An employee's week")
    public TimesheetWeekResponse getEmployeeTimesheetWeek(
            @PathVariable UUID employeeId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return timesheets.employeeWeek(employeeId, date);
    }

    @GetMapping("/employees/{employeeId}/timesheets/month")
    @Operation(summary = "An employee's month")
    public TimesheetMonthResponse getEmployeeTimesheetMonth(
            @PathVariable UUID employeeId,
            @RequestParam @Pattern(regexp = MONTH_PATTERN) String month) {
        return timesheets.employeeMonth(employeeId, month);
    }

    @GetMapping("/employees/{employeeId}/timesheets/days/{date}")
    @Operation(summary = "An employee's day", description = "Includes attendance locations; access is audited.")
    public TimesheetDayResponse getEmployeeTimesheetDay(
            @PathVariable UUID employeeId,
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return timesheets.employeeDay(employeeId, date);
    }
}
