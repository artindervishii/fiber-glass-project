package com.fiberglassaa.reports;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.reports.api.ReportScheduleRequest;
import com.fiberglassaa.reports.api.ReportScheduleResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/reports/schedules")
@Tag(name = "Reports")
public class ReportScheduleController {

    private final ReportScheduleService schedules;

    ReportScheduleController(ReportScheduleService schedules) {
        this.schedules = schedules;
    }

    @GetMapping
    @Operation(summary = "My scheduled exports", description = "Personal. Sorted by name by default.")
    public PageResponse<ReportScheduleResponse> listMyReportSchedules(@ParameterObject Pageable pageable) {
        return schedules.list(pageable);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Schedule an export",
            description = "Each run takes the period from period (in the company time zone), runs as the caller with "
                    + "the access they hold then, and lands in their export history; they get an alert, and an email "
                    + "with a link to the history when mail is configured (never the file). The filters are checked "
                    + "now as a run today would check them. VALIDATION_FAILED with fieldErrors[name] NOT_ALLOWED for "
                    + "a name the caller already uses, fieldErrors[period] for a period that does not fit the report, "
                    + "fieldErrors[dayOfWeek] / [dayOfMonth] REQUIRED for weekly / monthly schedules.")
    public ReportScheduleResponse createReportSchedule(@Valid @RequestBody ReportScheduleRequest request) {
        return schedules.create(request);
    }

    @GetMapping("/{scheduleId}")
    @Operation(summary = "One of my scheduled exports")
    public ReportScheduleResponse getMyReportSchedule(@PathVariable UUID scheduleId) {
        return schedules.get(scheduleId);
    }

    @PutMapping("/{scheduleId}")
    @Operation(summary = "Change, pause or resume one of my scheduled exports",
            description = "Send the version read; CONFLICT when the schedule was saved in between. The next run is "
                    + "worked out again from now.")
    public ReportScheduleResponse updateReportSchedule(@PathVariable UUID scheduleId,
                                                       @Valid @RequestBody ReportScheduleRequest request) {
        return schedules.update(scheduleId, request);
    }

    @DeleteMapping("/{scheduleId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete one of my scheduled exports",
            description = "Exports it already made stay in the history.")
    public void deleteReportSchedule(@PathVariable UUID scheduleId) {
        schedules.delete(scheduleId);
    }
}
