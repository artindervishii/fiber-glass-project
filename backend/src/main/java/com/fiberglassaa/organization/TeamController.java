package com.fiberglassaa.organization;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.organization.api.CreateTeamRequest;
import com.fiberglassaa.organization.api.TeamResponse;
import com.fiberglassaa.organization.api.TeamSummaryResponse;
import com.fiberglassaa.organization.api.UpdateTeamRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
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
@RequestMapping(ApiPaths.V1 + "/teams")
@Tag(name = "Teams", description = "Teams, members and supervisors. Changes require teams.manage.")
public class TeamController {

    private final TeamService teams;

    public TeamController(TeamService teams) {
        this.teams = teams;
    }

    @GetMapping
    @Operation(summary = "List teams", description = "Supervisors see the teams they supervise; teams.manage sees all. Sort: name.")
    public PageResponse<TeamSummaryResponse> listTeams(@RequestParam(required = false) @Nullable Boolean active,
                                                       @ParameterObject Pageable pageable) {
        return teams.list(active, pageable);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a team")
    public TeamResponse createTeam(@Valid @RequestBody CreateTeamRequest request) {
        return teams.create(request);
    }

    @GetMapping("/{teamId}")
    @Operation(summary = "Get a team with members and supervisors")
    public TeamResponse getTeam(@PathVariable UUID teamId) {
        return teams.get(teamId);
    }

    @PutMapping("/{teamId}")
    @Operation(summary = "Update a team")
    public TeamResponse updateTeam(@PathVariable UUID teamId, @Valid @RequestBody UpdateTeamRequest request) {
        return teams.update(teamId, request);
    }

    @DeleteMapping("/{teamId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete an empty team", description = "CONFLICT while the team still has members.")
    public void deleteTeam(@PathVariable UUID teamId) {
        teams.delete(teamId);
    }

    @PutMapping("/{teamId}/members/{employeeId}")
    @Operation(summary = "Add an employee to the team", description = "An employee belongs to one team: this moves them from their previous team.")
    public TeamResponse addTeamMember(@PathVariable UUID teamId, @PathVariable UUID employeeId) {
        return teams.addMember(teamId, employeeId);
    }

    @DeleteMapping("/{teamId}/members/{employeeId}")
    @Operation(summary = "Remove an employee from the team")
    public TeamResponse removeTeamMember(@PathVariable UUID teamId, @PathVariable UUID employeeId) {
        return teams.removeMember(teamId, employeeId);
    }

    @PutMapping("/{teamId}/supervisors/{employeeId}")
    @Operation(summary = "Make an employee a supervisor of the team", description = "Grants team scope; give the account the SUPERVISOR role for permissions.")
    public TeamResponse addTeamSupervisor(@PathVariable UUID teamId, @PathVariable UUID employeeId) {
        return teams.addSupervisor(teamId, employeeId);
    }

    @DeleteMapping("/{teamId}/supervisors/{employeeId}")
    @Operation(summary = "Remove a supervisor from the team")
    public TeamResponse removeTeamSupervisor(@PathVariable UUID teamId, @PathVariable UUID employeeId) {
        return teams.removeSupervisor(teamId, employeeId);
    }
}
