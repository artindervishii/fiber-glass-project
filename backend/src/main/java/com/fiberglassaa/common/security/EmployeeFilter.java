package com.fiberglassaa.common.security;

import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * Which employees' records a list query may return for the caller.
 * {@code all} wins over {@code employeeIds}; {@code excludedEmployeeId} is never allowed (own records
 * in review queues).
 */
public record EmployeeFilter(boolean all, Set<UUID> employeeIds, @Nullable UUID excludedEmployeeId) {

    public EmployeeFilter {
        employeeIds = Set.copyOf(employeeIds);
    }

    public static EmployeeFilter none() {
        return new EmployeeFilter(false, Set.of(), null);
    }

    public boolean allows(UUID employeeId) {
        if (employeeId.equals(excludedEmployeeId)) {
            return false;
        }
        return all || employeeIds.contains(employeeId);
    }

    /** True when the caller may see nobody: skip the query and return an empty page. */
    public boolean isEmpty() {
        return !all && employeeIds.isEmpty();
    }
}
