package com.fiberglassaa.notifications;

import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.ScopedPermission;
import java.util.Set;
import java.util.UUID;

/**
 * Which alerts one reader sees: alerts of permissions held for all employees, and of permissions held for the
 * supervised teams when they are about a member of those teams; alerts of global permissions the reader holds; never
 * alerts about the reader's own employee record. Personal alerts addressed to the reader are always included.
 * Collections are never empty (placeholders), so they can be bound to IN parameters.
 */
record AlertAudience(Set<ScopedPermission> allPermissions, Set<ScopedPermission> teamPermissions,
                     Set<UUID> supervised, Set<GlobalPermission> globalPermissions, UUID selfEmployeeId,
                     UUID userId) {
}
