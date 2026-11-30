package com.fiberglassaa.organization;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.organization.api.CreateProjectRequest;
import com.fiberglassaa.organization.api.ProjectResponse;
import com.fiberglassaa.organization.api.ProjectStatus;
import com.fiberglassaa.organization.api.UpdateProjectRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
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
@RequestMapping(ApiPaths.V1 + "/projects")
@Tag(name = "Projects", description = "Construction projects. Changes require projects.manage.")
public class ProjectController {

    private final ProjectService projects;

    public ProjectController(ProjectService projects) {
        this.projects = projects;
    }

    @GetMapping
    @Operation(summary = "List projects", description = "Sort: name, code, startsOn.")
    public PageResponse<ProjectResponse> listProjects(
            @RequestParam(required = false) @Nullable ProjectStatus status,
            @Parameter(description = "Matches code or name.") @RequestParam(required = false) @Nullable String search,
            @ParameterObject Pageable pageable) {
        return projects.list(status, search, pageable);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a project")
    public ProjectResponse createProject(@Valid @RequestBody CreateProjectRequest request) {
        return projects.create(request);
    }

    @GetMapping("/{projectId}")
    @Operation(summary = "Get a project")
    public ProjectResponse getProject(@PathVariable UUID projectId) {
        return projects.get(projectId);
    }

    @PutMapping("/{projectId}")
    @Operation(summary = "Update a project")
    public ProjectResponse updateProject(@PathVariable UUID projectId, @Valid @RequestBody UpdateProjectRequest request) {
        return projects.update(projectId, request);
    }
}
