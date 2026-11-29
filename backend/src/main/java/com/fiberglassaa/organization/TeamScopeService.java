package com.fiberglassaa.organization;

import com.fiberglassaa.common.security.TeamScopeLookup;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Team supervision lookups for {@link com.fiberglassaa.common.security.AccessScope}. Inactive teams grant nothing. */
@Service
@Transactional(readOnly = true)
public class TeamScopeService implements TeamScopeLookup {

    private final TeamRepository teams;

    public TeamScopeService(TeamRepository teams) {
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
}
