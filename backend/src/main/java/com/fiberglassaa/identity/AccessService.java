package com.fiberglassaa.identity;

import com.fiberglassaa.common.security.CurrentUser;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.RolePermissionLookup;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.identity.api.AccessPolicies;
import com.fiberglassaa.identity.api.AccessResponse;
import com.fiberglassaa.identity.api.EffectivePermission;
import com.fiberglassaa.organization.CompanySettingsService;
import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

/**
 * The caller's effective access, for clients that show or hide UI. Derived from the same role → permission
 * mapping the security layer uses, so it never claims more than the server enforces.
 */
@Service
public class AccessService {

    /** Permissions used in the app (own records, site reports written on site); they don't open the dashboard. */
    private static final Set<String> SELF_SERVICE = EnumSet.of(GlobalPermission.ATTENDANCE_RECORD,
                    GlobalPermission.CORRECTIONS_REQUEST, GlobalPermission.LEAVE_REQUEST,
                    GlobalPermission.DOCUMENTS_UPLOAD, GlobalPermission.SITEREPORTS_WRITE).stream()
            .map(GlobalPermission::code)
            .collect(Collectors.toUnmodifiableSet());

    private final CurrentUserProvider currentUser;
    private final CompanySettingsService settings;
    private final RolePermissionLookup rolePermissions;

    public AccessService(CurrentUserProvider currentUser, CompanySettingsService settings,
                         RolePermissionLookup rolePermissions) {
        this.currentUser = currentUser;
        this.settings = settings;
        this.rolePermissions = rolePermissions;
    }

    /** Whether an account with these roles may use the dashboard (same rule as {@code canUseDashboard}). */
    public boolean opensDashboard(Collection<String> roleCodes) {
        return canUseDashboard(effectivePermissions(rolePermissions.permissionsForRoles(roleCodes)));
    }

    /** With the company policies the dashboard labels by, for accounts that may use the dashboard. */
    public AccessResponse myAccess() {
        CurrentUser user = currentUser.current();
        List<EffectivePermission> permissions = effectivePermissions(user.permissions());
        boolean dashboard = canUseDashboard(permissions);
        AccessPolicies policies = dashboard ? new AccessPolicies(settings.attendancePolicy().overtimeRule()) : null;
        return new AccessResponse(user.userId(), user.employeeId(), user.roles().stream().sorted().toList(),
                permissions, dashboard, policies);
    }

    /** Scoped codes ({@code leave.read.team}) collapse to their base with the widest scope held. */
    static List<EffectivePermission> effectivePermissions(Set<String> codes) {
        Map<String, @Nullable Scope> widest = new TreeMap<>();
        for (String code : codes) {
            Scope scope = scopeSuffix(code);
            if (scope == null) {
                widest.putIfAbsent(code, null);
                continue;
            }
            String base = code.substring(0, code.length() - scope.name().length() - 1);
            Scope current = widest.get(base);
            if (current == null || scope.compareTo(current) > 0) {
                widest.put(base, scope);
            }
        }
        List<EffectivePermission> result = new ArrayList<>(widest.size());
        widest.forEach((code, scope) -> result.add(new EffectivePermission(code, scope)));
        return result;
    }

    static boolean canUseDashboard(List<EffectivePermission> permissions) {
        return permissions.stream().anyMatch(permission -> permission.scope() == null
                ? !SELF_SERVICE.contains(permission.code())
                : permission.scope() != Scope.SELF);
    }

    private static @Nullable Scope scopeSuffix(String code) {
        for (Scope scope : Scope.values()) {
            if (code.endsWith("." + scope.name().toLowerCase(Locale.ROOT))) {
                return scope;
            }
        }
        return null;
    }
}
