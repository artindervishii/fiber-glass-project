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
import com.fiberglassaa.identity.api.ResetEmployeePasswordRequest;
import com.fiberglassaa.identity.api.SendInvitationRequest;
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
            description = "onboarding ONE_TIME_PASSWORD (default) gives the account a temporary password: generated "
                    + "and returned once as oneTimePassword, or the administrator's own temporaryPassword (never "
                    + "returned). It expires after the company's temporaryPasswordHours (temporaryPasswordExpiresAt) "
                    + "and must be changed at the first sign-in. INVITATION emails an activation link instead (email "
                    + "required; temporaryPassword NOT_ALLOWED). A temporaryPassword that breaks the rules (GET "
                    + "/auth/password/policy) is VALIDATION_FAILED with fieldErrors[temporaryPassword]. A taken "
                    + "employee number or email is CONFLICT with fieldErrors[employeeNumber|email] NOT_ALLOWED. "
                    + "Publishes EmployeeAccountCreated. Requires employees.manage.")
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
    @Operation(summary = "Give an employee a new temporary password",
            description = "Without a body (or without temporaryPassword) a password is generated and returned once "
                    + "as oneTimePassword; with temporaryPassword the administrator's own is set and not returned. "
                    + "Either expires at expiresAt and must be changed at the next sign-in. Open links stop working "
                    + "and every session ends. If the employee had chosen their own password, their email address "
                    + "is told that an administrator reset it (never the password). Only SUPER_ADMIN may reset an "
                    + "administrator. Requires employees.manage.")
    public PasswordResetResponse resetEmployeePassword(@PathVariable UUID employeeId,
                                                       @Valid @RequestBody(required = false)
                                                       @Nullable ResetEmployeePasswordRequest request) {
        return employees.resetPassword(employeeId, request);
    }

    @PutMapping("/{employeeId}/roles")
    @Operation(summary = "Replace an employee's roles", description = "Only SUPER_ADMIN may grant SUPER_ADMIN or ADMIN.")
    public EmployeeResponse assignEmployeeRoles(@PathVariable UUID employeeId, @Valid @RequestBody AssignRolesRequest request) {
        return employees.assignRoles(employeeId, request);
    }

    @PostMapping("/{employeeId}/invitation")
    @Operation(summary = "Send, resend or copy the activation link",
            description = "A new activation (set-password) link replaces any earlier one, and an unused temporary "
                    + "password stops working. delivery EMAIL (default; also without a body) sends the welcome email "
                    + "(email required: VALIDATION_FAILED otherwise); LINK sends nothing and returns the link once as "
                    + "activationUrl. Only while the employee has not chosen a password (CONFLICT otherwise; reset "
                    + "it instead). RATE_LIMITED (Retry-After) after a few links within an hour. Requires "
                    + "employees.manage.")
    public InvitationResponse sendEmployeeInvitation(@PathVariable UUID employeeId,
                                                     @Valid @RequestBody(required = false)
                                                     @Nullable SendInvitationRequest request) {
        return employees.sendInvitation(employeeId, request);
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
