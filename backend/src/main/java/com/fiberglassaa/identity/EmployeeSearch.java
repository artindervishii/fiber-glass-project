package com.fiberglassaa.identity;

import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.EmployeeFilter;
import com.fiberglassaa.common.security.ScopedPermission;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Employee lookups for the global search, with the employee list's scope (employees.read). Terms are lower case
 * without SQL wildcards. Best matches first: exact number or email, then a name or number starting with the term,
 * then the rest. Inactive employees only on request, after all active ones.
 */
@Service
public class EmployeeSearch {

    public record Hit(UUID id, String employeeNumber, String displayName, @Nullable String jobTitle, boolean active) {
    }

    public record Hits(long total, List<Hit> items) {
    }

    private static final UUID NO_ID = new UUID(0, 0);

    private final EmployeeRepository employees;
    private final AccessScope accessScope;

    EmployeeSearch(EmployeeRepository employees, AccessScope accessScope) {
        this.employees = employees;
        this.accessScope = accessScope;
    }

    @Transactional(readOnly = true)
    public Hits search(String term, int limit, boolean includeInactive) {
        EmployeeFilter filter = accessScope.filterFor(ScopedPermission.EMPLOYEES_READ);
        if (filter.isEmpty()) {
            return new Hits(0, List.of());
        }
        Page<Employee> page = employees.rankedSearch(filter.all(), withPlaceholder(filter.employeeIds()), term,
                includeInactive, PageRequest.of(0, limit));
        return new Hits(page.getTotalElements(), page.map(EmployeeSearch::hit).getContent());
    }

    /** The given employees the caller may read, in no particular order. */
    @Transactional(readOnly = true)
    public List<Hit> visible(Collection<UUID> employeeIds) {
        EmployeeFilter filter = accessScope.filterFor(ScopedPermission.EMPLOYEES_READ);
        if (employeeIds.isEmpty() || filter.isEmpty()) {
            return List.of();
        }
        return employees.findAllByIdIn(employeeIds).stream()
                .filter(employee -> filter.allows(employee.getId()))
                .map(EmployeeSearch::hit)
                .toList();
    }

    /**
     * Up to {@code max} employees whose name, number or email contains the term, without a permission check: for
     * finding other records by their employee, which those records' own scope then restricts.
     */
    @Transactional(readOnly = true)
    public List<UUID> idsMatching(String term, int max) {
        return employees.findIdsMatching(term, PageRequest.of(0, max));
    }

    private static Hit hit(Employee employee) {
        return new Hit(employee.getId(), employee.getEmployeeNumber(), employee.displayName(), employee.getJobTitle(),
                employee.isActive());
    }

    private static Set<UUID> withPlaceholder(Set<UUID> ids) {
        return ids.isEmpty() ? Set.of(NO_ID) : ids;
    }
}
