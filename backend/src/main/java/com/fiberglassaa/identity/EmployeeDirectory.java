package com.fiberglassaa.identity;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.api.Search;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.security.AccessScope;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Employee lookups for other modules (attendance, timesheet, leave, notifications ...).
 * No permission checks here: callers check access with {@link AccessScope} first.
 */
@Service
@Transactional(readOnly = true)
public class EmployeeDirectory {

    /** Sort properties {@link #search(EmployeeQuery, Pageable)} accepts. */
    public static final Set<String> SORTABLE = Set.of("lastName", "firstName", "employeeNumber");
    private static final Sort DEFAULT_SORT = Sort.by("lastName", "firstName", "employeeNumber");
    private static final UUID NO_ID = new UUID(0, 0);
    private static final LocalDate FAR_PAST = LocalDate.of(1, 1, 1);
    private static final LocalDate FAR_FUTURE = LocalDate.of(9999, 12, 31);

    private final EmployeeRepository employees;
    private final UserRepository users;
    private final AccessScope accessScope;

    public EmployeeDirectory(EmployeeRepository employees, UserRepository users, AccessScope accessScope) {
        this.employees = employees;
        this.users = users;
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

    /**
     * Names of the accounts that did something (audit actors): the employee's name, or the account's email for
     * accounts without an employee record (e.g. administrators). Accounts with neither are left out.
     */
    public Map<UUID, String> actorNames(Collection<UUID> userIds) {
        Map<UUID, String> result = displayNamesByUserIds(userIds);
        Set<UUID> missing = new HashSet<>(userIds);
        missing.removeAll(result.keySet());
        if (!missing.isEmpty()) {
            users.findAllById(missing).forEach(user -> {
                String email = user.getEmail();
                if (email != null) {
                    result.put(user.getId(), email);
                }
            });
        }
        return result;
    }

    /**
     * A page of employees matching the query, by name unless sorted otherwise (sort: lastName, firstName,
     * employeeNumber; anything else is 400). No permission check: the query's scope comes from the caller.
     */
    public Page<EmployeeInfo> search(EmployeeQuery query, Pageable pageable) {
        Pageable page = Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT);
        if (query.matchesNobody()) {
            return new PageImpl<>(List.of(), page, 0);
        }
        EmployeeFilterIds scope = new EmployeeFilterIds(query);
        return employees.query(query.scope().all(), scope.restrictTo(), scope.excluded(), query.onlyIds() != null,
                scope.only(), query.active(),
                query.employedFrom() == null ? FAR_PAST : query.employedFrom(),
                query.employedTo() == null ? FAR_FUTURE : query.employedTo(),
                Search.containsPattern(query.search()), page).map(EmployeeInfo::of);
    }

    /** JPQL "in" needs non-empty collections; placeholders never match a real employee. */
    private record EmployeeFilterIds(Set<UUID> restrictTo, Set<UUID> only, UUID excluded) {

        EmployeeFilterIds(EmployeeQuery query) {
            this(withPlaceholder(query.scope().employeeIds()),
                    withPlaceholder(query.onlyIds() == null ? Set.of() : query.onlyIds()),
                    query.scope().excludedEmployeeId() == null ? NO_ID : query.scope().excludedEmployeeId());
        }

        private static Set<UUID> withPlaceholder(Set<UUID> ids) {
            Set<UUID> result = new HashSet<>(ids);
            result.add(NO_ID);
            return result;
        }
    }

    /** IDs of all active employees (e.g. recipients of a company announcement). */
    public List<UUID> activeEmployeeIds() {
        return employees.findActiveIds();
    }
}
