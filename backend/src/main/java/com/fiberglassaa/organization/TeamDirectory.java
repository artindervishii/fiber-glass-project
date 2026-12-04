package com.fiberglassaa.organization;

import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.security.TeamScopeLookup;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Team lookups for other modules and for {@link com.fiberglassaa.common.security.AccessScope}.
 * Inactive teams grant no supervision and have no "team mates".
 */
@Service
@Transactional(readOnly = true)
public class TeamDirectory implements TeamScopeLookup {

    private final TeamRepository teams;

    public TeamDirectory(TeamRepository teams) {
        this.teams = teams;
    }

    @Override
    public Set<UUID> employeesSupervisedBy(UUID supervisorEmployeeId) {
        return Set.copyOf(teams.findMemberIdsSupervisedBy(supervisorEmployeeId));
    }

    @Override
    public boolean supervises(UUID supervisorEmployeeId, UUID employeeId) {
        return teams.isSupervisedBy(supervisorEmployeeId, employeeId);
    }

    /** The employee's team (an employee belongs to at most one). */
    public Optional<IdName> teamOf(UUID employeeId) {
        return teams.findTeamOfMember(employeeId).map(team -> new IdName(team.getId(), team.getName()));
    }

    /** Teams of many employees in one query; employees without a team are left out. */
    public Map<UUID, IdName> teamsOf(Collection<UUID> employeeIds) {
        Map<UUID, IdName> result = new HashMap<>();
        if (employeeIds.isEmpty()) {
            return result;
        }
        for (Object[] row : teams.findTeamsOfMembers(Set.copyOf(employeeIds))) {
            result.put((UUID) row[0], new IdName((UUID) row[1], (String) row[2]));
        }
        return result;
    }

    /** The other members of the employee's (active) team: the crew, e.g. for the suggested clock-out. */
    public Set<UUID> teamMatesOf(UUID employeeId) {
        return Set.copyOf(teams.findTeamMates(employeeId));
    }

    /** Supervisors of the employee's (active) team, never the employee themself. */
    public List<UUID> supervisorsOf(UUID employeeId) {
        return List.copyOf(new LinkedHashSet<>(teams.findSupervisorsOf(employeeId)));
    }

    /**
     * Supervisors of many employees' (active) teams in one query, never the employee themself; employees without
     * one are left out.
     */
    public Map<UUID, Set<UUID>> supervisorsOfAll(Collection<UUID> employeeIds) {
        Map<UUID, Set<UUID>> result = new HashMap<>();
        if (employeeIds.isEmpty()) {
            return result;
        }
        for (Object[] row : teams.findSupervisorsOfMembers(Set.copyOf(employeeIds))) {
            result.computeIfAbsent((UUID) row[0], member -> new LinkedHashSet<>()).add((UUID) row[1]);
        }
        return result;
    }

    /** ID and name of the given teams, active or not, without a permission check; unknown IDs are left out. */
    public Map<UUID, IdName> refs(Collection<UUID> teamIds) {
        Map<UUID, IdName> result = new HashMap<>();
        if (teamIds.isEmpty()) {
            return result;
        }
        for (Object[] row : teams.findNames(Set.copyOf(teamIds))) {
            result.put((UUID) row[0], new IdName((UUID) row[0], (String) row[1]));
        }
        return result;
    }

    /** Members of the given teams (e.g. recipients of a team update). */
    public Set<UUID> membersOf(Collection<UUID> teamIds) {
        if (teamIds.isEmpty()) {
            return Set.of();
        }
        return Set.copyOf(teams.findMemberIdsOfTeams(Set.copyOf(teamIds)));
    }

    /** Teams the employee supervises (active or not). */
    public List<IdName> teamsSupervisedBy(UUID employeeId) {
        return teams.findTeamsSupervisedBy(employeeId).stream()
                .map(row -> new IdName((UUID) row[0], (String) row[1]))
                .toList();
    }
}
