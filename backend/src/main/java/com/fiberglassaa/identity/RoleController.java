package com.fiberglassaa.identity;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.identity.api.CreateRoleRequest;
import com.fiberglassaa.identity.api.PermissionResponse;
import com.fiberglassaa.identity.api.RoleResponse;
import com.fiberglassaa.identity.api.UpdateRoleRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1)
@Tag(name = "Roles", description = "Roles and permissions. Requires roles.manage (reading: employees.manage or roles.manage).")
public class RoleController {

    private final RoleService roles;

    public RoleController(RoleService roles) {
        this.roles = roles;
    }

    @GetMapping("/roles")
    @Operation(summary = "List roles with their permissions")
    public List<RoleResponse> listRoles() {
        return roles.listRoles();
    }

    @PostMapping("/roles")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a custom role")
    public RoleResponse createRole(@Valid @RequestBody CreateRoleRequest request) {
        return roles.create(request);
    }

    @PutMapping("/roles/{roleId}")
    @Operation(summary = "Update a role's name, description and permissions")
    public RoleResponse updateRole(@PathVariable UUID roleId, @Valid @RequestBody UpdateRoleRequest request) {
        return roles.update(roleId, request);
    }

    @DeleteMapping("/roles/{roleId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete a custom role", description = "System roles and roles still assigned to users cannot be deleted (CONFLICT).")
    public void deleteRole(@PathVariable UUID roleId) {
        roles.delete(roleId);
    }

    @GetMapping("/permissions")
    @Operation(summary = "List all permissions")
    public List<PermissionResponse> listPermissions() {
        return roles.listPermissions();
    }
}
