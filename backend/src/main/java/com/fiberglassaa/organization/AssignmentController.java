package com.fiberglassaa.organization;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.organization.api.AssignmentResponse;
import com.fiberglassaa.organization.api.CreateAssignmentRequest;
import com.fiberglassaa.organization.api.UpdateAssignmentRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/employee-assignments")
@Tag(name = "Assignments", description = "Employee ↔ project / job site assignments. Changes require projects.manage.")
public class AssignmentController {

    private final AssignmentService assignments;

    public AssignmentController(AssignmentService assignments) {
        this.assignments = assignments;
    }

    @GetMapping
    @Operation(summary = "List assignments", description = "Sort: validFrom.")
    public PageResponse<AssignmentResponse> listAssignments(
            @RequestParam(required = false) @Nullable UUID employeeId,
            @RequestParam(required = false) @Nullable UUID projectId,
            @RequestParam(required = false) @Nullable UUID jobSiteId,
            @Parameter(description = "Only assignments valid on this date.") @RequestParam(required = false) @Nullable LocalDate activeOn,
            @ParameterObject Pageable pageable) {
        return assignments.list(employeeId, projectId, jobSiteId, activeOn, pageable);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Assign an employee to a project or job site")
    public AssignmentResponse createAssignment(@Valid @RequestBody CreateAssignmentRequest request) {
        return assignments.create(request);
    }

    @PutMapping("/{assignmentId}")
    @Operation(summary = "Change an assignment's job site or dates")
    public AssignmentResponse updateAssignment(@PathVariable UUID assignmentId,
                                               @Valid @RequestBody UpdateAssignmentRequest request) {
        return assignments.update(assignmentId, request);
    }

    @DeleteMapping("/{assignmentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete an assignment")
    public void deleteAssignment(@PathVariable UUID assignmentId) {
        assignments.delete(assignmentId);
    }
}
