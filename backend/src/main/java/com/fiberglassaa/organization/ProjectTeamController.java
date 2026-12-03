package com.fiberglassaa.organization;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.organization.api.CreateProjectTeamAssignmentRequest;
import com.fiberglassaa.organization.api.ProjectTeamAssignmentResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/projects/{projectId}/teams")
@Tag(name = "Projects", description = "Construction projects. Changes require projects.manage.")
public class ProjectTeamController {

    private final ProjectTeamService projectTeams;

    public ProjectTeamController(ProjectTeamService projectTeams) {
        this.projectTeams = projectTeams;
    }

    @GetMapping
    @Operation(summary = "List the teams assigned to a project", description = "Newest validFrom first.")
    public List<ProjectTeamAssignmentResponse> listProjectTeams(@PathVariable UUID projectId) {
        return projectTeams.list(projectId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Assign a team to a project",
            description = "Creates an employee assignment for every current member (shown in /employee-assignments "
                    + "and used by the app's job-site list); later members are added and leavers removed "
                    + "automatically. CONFLICT when the team already has an overlapping assignment to the project.")
    public ProjectTeamAssignmentResponse assignProjectTeam(@PathVariable UUID projectId,
                                                           @Valid @RequestBody CreateProjectTeamAssignmentRequest request) {
        return projectTeams.assign(projectId, request);
    }

    @DeleteMapping("/{teamAssignmentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remove a team from a project", description = "Removes the members' assignments it created.")
    public void removeProjectTeam(@PathVariable UUID projectId, @PathVariable UUID teamAssignmentId) {
        projectTeams.remove(projectId, teamAssignmentId);
    }
}
