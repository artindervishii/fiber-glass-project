package com.fiberglassaa.common.security;

import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * The authenticated caller, built from the access token. {@code employeeId} is null for accounts
 * without an employee record (e.g. a pure system administrator).
 */
public record CurrentUser(UUID userId, @Nullable UUID employeeId, Set<String> roles, Set<String> permissions) {

    public CurrentUser {
        roles = Set.copyOf(roles);
        permissions = Set.copyOf(permissions);
    }

    public boolean hasPermission(String code) {
        return permissions.contains(code);
    }

    public boolean hasRole(String role) {
        return roles.contains(role);
    }
}
