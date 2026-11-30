package com.fiberglassaa.identity;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.security.AccessScope;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Employee lookups for other modules (attendance, timesheet, leave, notifications ...).
 * No permission checks here: callers check access with {@link AccessScope} first.
 */
@Service
@Transactional(readOnly = true)
public class EmployeeDirectory {

    private final EmployeeRepository employees;
    private final AccessScope accessScope;

    public EmployeeDirectory(EmployeeRepository employees, AccessScope accessScope) {
        this.employees = employees;
        this.accessScope = accessScope;
    }

    /** The employee, or NOT_FOUND. */
    public EmployeeInfo get(UUID employeeId) {
        return find(employeeId).orElseThrow(() -> ApiException.notFound("Employee not found."));
    }

    public Optional<EmployeeInfo> find(UUID employeeId) {
        return employees.findById(employeeId).map(EmployeeInfo::of);
    }

    public Optional<EmployeeInfo> findByUserId(UUID userId) {
        return employees.findByUserId(userId).map(EmployeeInfo::of);
    }

    /** The signed-in employee (FORBIDDEN for accounts without an employee record). */
    public EmployeeInfo current() {
        return get(accessScope.currentEmployeeId());
    }

    public boolean exists(UUID employeeId) {
        return employees.existsById(employeeId);
    }

    /** References for many employees in one query; unknown IDs are left out. */
    public Map<UUID, EmployeeRef> refs(Collection<UUID> employeeIds) {
        Map<UUID, EmployeeRef> result = new HashMap<>();
        if (employeeIds.isEmpty()) {
            return result;
        }
        for (Employee employee : employees.findAllByIdIn(Set.copyOf(employeeIds))) {
            result.put(employee.getId(), new EmployeeRef(employee.getId(), employee.getEmployeeNumber(),
                    employee.displayName()));
        }
        return result;
    }

    public EmployeeRef ref(UUID employeeId) {
        return get(employeeId).toRef();
    }

    /** Many employees in one query; unknown IDs are left out. */
    public Map<UUID, EmployeeInfo> findAll(Collection<UUID> employeeIds) {
        Map<UUID, EmployeeInfo> result = new HashMap<>();
        if (!employeeIds.isEmpty()) {
            employees.findAllByIdIn(Set.copyOf(employeeIds)).forEach(e -> result.put(e.getId(), EmployeeInfo.of(e)));
        }
        return result;
    }

    /** Display names keyed by user ID (decided-by names, audit actors); users without an employee are left out. */
    public Map<UUID, String> displayNamesByUserIds(Collection<UUID> userIds) {
        Map<UUID, String> result = new HashMap<>();
        if (!userIds.isEmpty()) {
            employees.findAllByUserIdIn(Set.copyOf(userIds)).forEach(e -> result.put(e.getUserId(), e.displayName()));
        }
        return result;
    }

    /** IDs of all active employees (e.g. recipients of a company announcement). */
    public List<UUID> activeEmployeeIds() {
        return employees.findActiveIds();
    }
}
