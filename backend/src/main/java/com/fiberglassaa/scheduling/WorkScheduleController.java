package com.fiberglassaa.scheduling;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.scheduling.api.CreateWorkScheduleRequest;
import com.fiberglassaa.scheduling.api.UpdateWorkScheduleRequest;
import com.fiberglassaa.scheduling.api.WorkScheduleResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/work-schedules")
@Tag(name = "Work schedules", description = "Contracted hours per weekday. Changes require schedules.manage.")
public class WorkScheduleController {

    private final WorkScheduleAdminService schedules;

    public WorkScheduleController(WorkScheduleAdminService schedules) {
        this.schedules = schedules;
    }

    @GetMapping
    @Operation(summary = "List work schedules")
    public List<WorkScheduleResponse> listWorkSchedules() {
        return schedules.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a work schedule")
    public WorkScheduleResponse createWorkSchedule(@Valid @RequestBody CreateWorkScheduleRequest request) {
        return schedules.create(request);
    }

    @GetMapping("/{scheduleId}")
    @Operation(summary = "Get a work schedule")
    public WorkScheduleResponse getWorkSchedule(@PathVariable UUID scheduleId) {
        return schedules.get(scheduleId);
    }

    @PutMapping("/{scheduleId}")
    @Operation(summary = "Update a work schedule", description = "Affects targets of all employees on this schedule from now on.")
    public WorkScheduleResponse updateWorkSchedule(@PathVariable UUID scheduleId,
                                                   @Valid @RequestBody UpdateWorkScheduleRequest request) {
        return schedules.update(scheduleId, request);
    }
}
