package com.fiberglassaa.identity;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.Versions;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ApiFieldError;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.identity.api.CreateRoleRequest;
import com.fiberglassaa.identity.api.PermissionResponse;
import com.fiberglassaa.identity.api.RoleResponse;
import com.fiberglassaa.identity.api.UpdateRoleRequest;
import java.time.Clock;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Roles and their permissions. Changing a system role's permissions needs roles.manage too. */
@Service
public class RoleService {

    private final RoleRepository roles;
    private final PermissionRepository permissions;
    private final UserRepository users;
    private final RolePermissionService rolePermissions;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final Clock clock;

    public RoleService(RoleRepository roles, PermissionRepository permissions, UserRepository users,
                       RolePermissionService rolePermissions, AccessScope accessScope, AuditService audit,
                       Clock clock) {
        this.roles = roles;
        this.permissions = permissions;
        this.users = users;
        this.rolePermissions = rolePermissions;
        this.accessScope = accessScope;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<RoleResponse> listRoles() {
        requireReader();
        return roles.findAllWithPermissions().stream().map(IdentityMapper::role).toList();
    }

    @Transactional(readOnly = true)
    public List<PermissionResponse> listPermissions() {
        requireReader();
        return permissions.findAllByOrderByCode().stream().map(IdentityMapper::permission).toList();
    }

    @Transactional
    public RoleResponse create(CreateRoleRequest request) {
        accessScope.require(GlobalPermission.ROLES_MANAGE);
        if (roles.existsByCode(request.code())) {
            throw new ApiException(ErrorCode.CONFLICT, "Role code already exists.",
                    List.of(new ApiFieldError("code", FieldErrorCode.NOT_ALLOWED)));
        }
        Role role = roles.save(new Role(request.code(), request.name().strip(), request.description(),
                resolve(request.permissions()), clock.instant()));
        rolePermissions.reload();
        audit.record("ROLE_CREATED", "ROLE", role.getId(), null, Map.of("code", role.getCode(),
                "permissions", request.permissions()));
        return IdentityMapper.role(role);
    }

    @Transactional
    public RoleResponse update(UUID roleId, UpdateRoleRequest request) {
        accessScope.require(GlobalPermission.ROLES_MANAGE);
        Role role = load(roleId);
        Versions.require(role.getVersion(), request.version());
        if (role.isSystem() && RoleCodes.SUPER_ADMIN.equals(role.getCode())) {
            throw ApiException.conflict("SUPER_ADMIN always has every permission.");
        }
        role.update(request.name().strip(), request.description(), resolve(request.permissions()), clock.instant());
        roles.saveAndFlush(role);
        rolePermissions.reload();
        audit.record("ROLE_UPDATED", "ROLE", roleId, null, Map.of("code", role.getCode(),
                "permissions", request.permissions()));
        return IdentityMapper.role(role);
    }

    @Transactional
    public void delete(UUID roleId) {
        accessScope.require(GlobalPermission.ROLES_MANAGE);
        Role role = load(roleId);
        if (role.isSystem()) {
            throw ApiException.conflict("System roles cannot be deleted.");
        }
        if (users.existsWithRole(roleId)) {
            throw ApiException.conflict("The role is still assigned to users.");
        }
        roles.delete(role);
        rolePermissions.reload();
        audit.record("ROLE_DELETED", "ROLE", roleId, null, Map.of("code", role.getCode()));
    }

    private void requireReader() {
        if (!accessScope.has(GlobalPermission.ROLES_MANAGE) && !accessScope.has(GlobalPermission.EMPLOYEES_MANAGE)) {
            throw ApiException.forbidden();
        }
    }

    private Role load(UUID roleId) {
        return roles.findById(roleId).orElseThrow(() -> ApiException.notFound("Role not found."));
    }

    private List<Permission> resolve(List<String> codes) {
        List<Permission> resolved = permissions.findByCodeIn(codes);
        if (resolved.size() != new HashSet<>(codes).size()) {
            throw ApiException.invalidField("permissions", FieldErrorCode.INVALID);
        }
        return resolved;
    }
}
