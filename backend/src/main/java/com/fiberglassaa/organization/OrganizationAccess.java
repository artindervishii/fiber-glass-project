package com.fiberglassaa.organization;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import org.springframework.stereotype.Component;

/** Who may read projects, job sites and assignments: managers, supervisors and HR/admin/payroll. */
@Component
class OrganizationAccess {

    private final AccessScope accessScope;

    OrganizationAccess(AccessScope accessScope) {
        this.accessScope = accessScope;
    }

    void requireRead() {
        if (accessScope.has(GlobalPermission.PROJECTS_MANAGE)) {
            return;
        }
        Scope scope = accessScope.scopeOf(ScopedPermission.EMPLOYEES_READ).orElse(Scope.SELF);
        if (scope == Scope.SELF) {
            throw ApiException.forbidden();
        }
    }

    boolean readsAllEmployees() {
        return accessScope.has(GlobalPermission.PROJECTS_MANAGE)
                || accessScope.scopeOf(ScopedPermission.EMPLOYEES_READ).orElse(Scope.SELF) == Scope.ALL;
    }
}
