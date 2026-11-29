package com.fiberglassaa.common.security;

import com.fiberglassaa.common.error.ApiException;
import java.util.HashSet;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Answers "may the caller do permission P on employee E" using the SELF / TEAM / ALL scopes.
 * Call it from services before reading or changing another employee's records; never trust an
 * employee ID from the client for self-service, use {@link #currentEmployeeId()}.
 */
@Service
public class AccessScope {

    private final CurrentUserProvider currentUser;
    private final TeamScopeLookup teams;

    public AccessScope(CurrentUserProvider currentUser, TeamScopeLookup teams) {
        this.currentUser = currentUser;
        this.teams = teams;
    }

    public boolean has(GlobalPermission permission) {
        return currentUser.current().hasPermission(permission.code());
    }

    /** Throws FORBIDDEN unless the caller holds the permission. */
    public void require(GlobalPermission permission) {
        if (!has(permission)) {
            throw ApiException.forbidden();
        }
    }

    /** The widest scope the caller holds for the permission, if any. */
    public Optional<Scope> scopeOf(ScopedPermission permission) {
        CurrentUser user = currentUser.current();
        for (Scope scope : new Scope[] {Scope.ALL, Scope.TEAM, Scope.SELF}) {
            if (user.hasPermission(permission.code(scope))) {
                return Optional.of(scope);
            }
        }
        return Optional.empty();
    }

    public boolean can(ScopedPermission permission, UUID employeeId) {
        CurrentUser user = currentUser.current();
        UUID self = user.employeeId();
        boolean isSelf = employeeId.equals(self);
        if (isSelf && !permission.appliesToSelf()) {
            return false;
        }
        if (user.hasPermission(permission.code(Scope.ALL))) {
            return true;
        }
        if (self == null) {
            return false;
        }
        if (user.hasPermission(permission.code(Scope.TEAM)) && (isSelf || teams.supervises(self, employeeId))) {
            return true;
        }
        return isSelf && user.hasPermission(permission.code(Scope.SELF));
    }

    /** Throws FORBIDDEN unless the caller may use the permission on the employee's records. */
    public void require(ScopedPermission permission, UUID employeeId) {
        if (!can(permission, employeeId)) {
            throw ApiException.forbidden();
        }
    }

    /** Employees whose records a list query may include for the caller. */
    public EmployeeFilter filterFor(ScopedPermission permission) {
        CurrentUser user = currentUser.current();
        UUID self = user.employeeId();
        UUID excluded = permission.appliesToSelf() ? null : self;
        if (user.hasPermission(permission.code(Scope.ALL))) {
            return new EmployeeFilter(true, Set.of(), excluded);
        }
        if (self == null) {
            return EmployeeFilter.none();
        }
        Set<UUID> ids = new HashSet<>();
        if (user.hasPermission(permission.code(Scope.TEAM))) {
            ids.addAll(teams.employeesSupervisedBy(self));
            if (permission.appliesToSelf()) {
                ids.add(self);
            }
        } else if (permission.appliesToSelf() && user.hasPermission(permission.code(Scope.SELF))) {
            ids.add(self);
        }
        if (excluded != null) {
            ids.remove(excluded);
        }
        return new EmployeeFilter(false, ids, excluded);
    }

    /**
     * Employee ID of the caller for self-service endpoints ({@code /me/...}). FORBIDDEN when the
     * account has no employee record.
     */
    public UUID currentEmployeeId() {
        UUID employeeId = currentUser.current().employeeId();
        if (employeeId == null) {
            throw ApiException.forbidden();
        }
        return employeeId;
    }

    /** Checks a self-service permission and returns the caller's employee ID. */
    public UUID requireSelf(GlobalPermission permission) {
        require(permission);
        return currentEmployeeId();
    }

    public UUID currentUserId() {
        return currentUser.current().userId();
    }
}
