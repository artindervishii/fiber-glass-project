package com.fiberglassaa.identity;

import com.fiberglassaa.common.security.EmployeeFilter;
import java.time.LocalDate;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * A search over employees for management lists that aggregate other modules' data (hours, leave calendar,
 * exports). The caller builds {@code scope} with {@code AccessScope.filterFor(...)} for the permission it checks.
 *
 * @param scope        employees the caller may see; {@code excludedEmployeeId} is never returned
 * @param onlyIds      narrows the result further (team members, one employee); null = no narrowing
 * @param active       only active (true) or inactive (false) employees; null = both
 * @param search       free text over name, employee number and email
 * @param employedFrom with {@code employedTo}: only employees employed and active during part of the period:
 *                     from the hire date (without one, the day the record was created) to the leaving date, and
 *                     for a deactivated employee no later than the day of deactivation (days in the employee's
 *                     time zone)
 */
public record EmployeeQuery(EmployeeFilter scope, @Nullable Set<UUID> onlyIds, @Nullable Boolean active,
                            @Nullable String search, @Nullable LocalDate employedFrom,
                            @Nullable LocalDate employedTo) {

    public EmployeeQuery {
        onlyIds = onlyIds == null ? null : Set.copyOf(onlyIds);
    }

    /** True when nobody can match: skip the query. */
    public boolean matchesNobody() {
        return scope.isEmpty() || (onlyIds != null && onlyIds.isEmpty());
    }
}
