package com.fiberglassaa.identity;

import com.fiberglassaa.common.security.RolePermissionLookup;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Role → permission mapping used on every authenticated request. Held in memory and reloaded
 * after role changes ({@link #reload()}); the table is tiny.
 */
@Service
public class RolePermissionService implements RolePermissionLookup {

    private final RoleRepository roles;
    private volatile Map<String, Set<String>> cache;

    public RolePermissionService(RoleRepository roles) {
        this.roles = roles;
    }

    @Override
    public Set<String> permissionsForRoles(Collection<String> roleCodes) {
        Map<String, Set<String>> mapping = mapping();
        Set<String> result = new HashSet<>();
        for (String role : roleCodes) {
            result.addAll(mapping.getOrDefault(role, Set.of()));
        }
        return result;
    }

    /**
     * Drops the cached mapping once the current transaction commits (immediately without one), so no
     * request can cache the old mapping in between. Call after changing roles.
     */
    public void reload() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    cache = null;
                }
            });
        } else {
            cache = null;
        }
    }

    private Map<String, Set<String>> mapping() {
        Map<String, Set<String>> current = cache;
        if (current == null) {
            current = load();
            cache = current;
        }
        return current;
    }

    private Map<String, Set<String>> load() {
        Map<String, Set<String>> mapping = new HashMap<>();
        for (Object[] row : roles.findAllRolePermissionCodes()) {
            mapping.computeIfAbsent((String) row[0], key -> new HashSet<>()).add((String) row[1]);
        }
        mapping.replaceAll((role, permissions) -> Set.copyOf(permissions));
        return Map.copyOf(mapping);
    }
}
