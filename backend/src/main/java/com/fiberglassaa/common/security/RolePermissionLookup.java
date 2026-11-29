package com.fiberglassaa.common.security;

import java.util.Collection;
import java.util.Set;

/** Resolves role codes to permission codes. Implemented by the identity module. */
public interface RolePermissionLookup {

    Set<String> permissionsForRoles(Collection<String> roleCodes);
}
