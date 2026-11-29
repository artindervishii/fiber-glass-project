package com.fiberglassaa.common.security;

import java.util.Set;
import java.util.UUID;

/** Answers team-scope questions for {@link AccessScope}. Implemented by the organization module. */
public interface TeamScopeLookup {

    /** Members of all teams the given employee supervises. */
    Set<UUID> employeesSupervisedBy(UUID supervisorEmployeeId);

    /** Whether the employee is a member of a team the supervisor supervises. */
    boolean supervises(UUID supervisorEmployeeId, UUID employeeId);
}
