package com.fiberglassaa.identity;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.identity.api.AssignRolesRequest;
import com.fiberglassaa.identity.api.CreateEmployeeRequest;
import com.fiberglassaa.identity.api.EmployeeCreatedResponse;
import com.fiberglassaa.identity.api.EmployeeResponse;
import com.fiberglassaa.identity.api.EmployeeSummaryResponse;
import com.fiberglassaa.identity.api.InvitationFilter;
import com.fiberglassaa.identity.api.InvitationResponse;
import com.fiberglassaa.identity.api.PasswordResetResponse;
import com.fiberglassaa.identity.api.UpdateEmployeeRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/employees")
@Tag(name = "Employees", description = "Employee accounts (admin dashboard). Requires employees.read.* or employees.manage.")
public class EmployeeController {

    private final EmployeeService employees;

    public EmployeeController(EmployeeService employees) {
        this.employees = employees;
    }

    @GetMapping
    @Operation(summary = "List employees", description = "Scoped: supervisors see their teams, HR/admin everyone. "
            + "Each row has the work schedule, the team's supervisor and, where the caller may read the employee's "
            + "attendance, the current attendanceState. Sort: lastName, firstName, employeeNumber.")
    public PageResponse<EmployeeSummaryResponse> listEmployees(
            @Parameter(description = "Matches name, employee number or email.") @RequestParam(required = false) @Nullable String search,
            @RequestParam(required = false) @Nullable UUID teamId,
            @RequestParam(required = false) @Nullable Boolean active,
            @Parameter(description = "Role code, e.g. SUPERVISOR: only employees whose account holds that role "
                    + "(Settings > Roles: totalItems is the role's number of users).")
            @RequestParam(required = false) @Nullable String role,
            @Parameter(description = "Status of the newest invitation (PENDING, ACCEPTED, EXPIRED, REVOKED) or NONE: "
                    + "never invited.")
            @RequestParam(required = false) @Nullable InvitationFilter invitation,
            @ParameterObject Pageable pageable) {
        return employees.list(search, teamId, active, role, invitation, pageable);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create an employee and login account",
            description = "onboarding ONE_TIME_PASSWORD (default) returns a one-time password once; INVITATION emails a "
                    + "set-password link instead (email required). Publishes EmployeeAccountCreated. Requires "
                    + "employees.manage.")
    public EmployeeCreatedResponse createEmployee(@Valid @RequestBody CreateEmployeeRequest request) {
        return employees.create(request);
    }

    @GetMapping("/{employeeId}")
    @Operation(summary = "Get an employee")
    public EmployeeResponse getEmployee(@PathVariable UUID employeeId) {
        return employees.get(employeeId);
    }

    @PutMapping("/{employeeId}")
    @Operation(summary = "Update an employee", description = "CONFLICT when the version is stale.")
    public EmployeeResponse updateEmployee(@PathVariable UUID employeeId, @Valid @RequestBody UpdateEmployeeRequest request) {
        return employees.update(employeeId, request);
    }

    @PostMapping("/{employeeId}/activate")
    @Operation(summary = "Activate an employee and enable their account")
    public EmployeeResponse activateEmployee(@PathVariable UUID employeeId) {
        return employees.setActive(employeeId, true);
    }

    @PostMapping("/{employeeId}/deactivate")
    @Operation(summary = "Deactivate an employee", description = "Disables the account and revokes all its refresh tokens.")
    public EmployeeResponse deactivateEmployee(@PathVariable UUID employeeId) {
        return employees.setActive(employeeId, false);
    }

    @PostMapping("/{employeeId}/reset-password")
    @Operation(summary = "Reset an employee's password", description = "Returns a one-time password; the employee must change it at next login.")
    public PasswordResetResponse resetEmployeePassword(@PathVariable UUID employeeId) {
        return employees.resetPassword(employeeId);
    }

    @PutMapping("/{employeeId}/roles")
    @Operation(summary = "Replace an employee's roles", description = "Only SUPER_ADMIN may grant SUPER_ADMIN or ADMIN.")
    public EmployeeResponse assignEmployeeRoles(@PathVariable UUID employeeId, @Valid @RequestBody AssignRolesRequest request) {
        return employees.assignRoles(employeeId, request);
    }

    @PostMapping("/{employeeId}/invitation")
    @Operation(summary = "Send or resend the invitation email",
            description = "A new set-password link replaces any earlier one. Only for accounts that have not signed in "
                    + "yet (CONFLICT otherwise) and have an email (VALIDATION_FAILED otherwise). Requires "
                    + "employees.manage.")
    public InvitationResponse sendEmployeeInvitation(@PathVariable UUID employeeId) {
        return employees.sendInvitation(employeeId);
    }

    @DeleteMapping("/{employeeId}/invitation")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Revoke the pending invitation", description = "Its link stops working. Requires employees.manage.")
    public void revokeEmployeeInvitation(@PathVariable UUID employeeId) {
        employees.revokeInvitation(employeeId);
    }

    @PostMapping("/{employeeId}/mfa/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Reset an employee's two-step sign-in",
            description = "Removes the authenticator and recovery codes and ends the account's dashboard sessions; the "
                    + "next dashboard sign-in sets it up again when the policy requires it. Only SUPER_ADMIN may "
                    + "reset an administrator. CONFLICT when it is not set up. Requires employees.manage.")
    public void resetEmployeeMfa(@PathVariable UUID employeeId) {
        employees.resetMfa(employeeId);
    }
}
