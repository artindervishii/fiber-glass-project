package com.fiberglassaa.identity;

import com.fiberglassaa.attendance.api.AttendanceState;
import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.identity.api.AccountInfo;
import com.fiberglassaa.identity.api.AccountSetupState;
import com.fiberglassaa.identity.api.InvitationResponse;
import com.fiberglassaa.identity.api.EmployeeResponse;
import com.fiberglassaa.identity.api.EmployeeSummaryResponse;
import com.fiberglassaa.identity.api.NotificationPreferences;
import com.fiberglassaa.identity.api.PermissionResponse;
import com.fiberglassaa.identity.api.QuietHours;
import com.fiberglassaa.identity.api.RoleResponse;
import com.fiberglassaa.identity.api.WorkScheduleRef;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import org.jspecify.annotations.Nullable;

/** Entity → DTO mapping for the identity module. */
final class IdentityMapper {

    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");

    private IdentityMapper() {
    }

    static EmployeeSummaryResponse summary(Employee employee, @Nullable IdName team,
                                           @Nullable WorkScheduleRef schedule, @Nullable EmployeeRef supervisor,
                                           @Nullable AttendanceState attendanceState,
                                           @Nullable AccountSetupState setupState) {
        return new EmployeeSummaryResponse(employee.getId(), employee.getEmployeeNumber(), employee.getFirstName(),
                employee.getLastName(), employee.displayName(), employee.getEmail(), employee.getJobTitle(), team,
                employee.isActive(), schedule, supervisor, attendanceState, setupState);
    }

    static EmployeeResponse employee(Employee employee, @Nullable User user, WorkScheduleRef schedule,
                                     @Nullable IdName team, List<IdName> supervisedTeams, boolean mfaEnabled,
                                     @Nullable AccountSetupState setupState, @Nullable InvitationResponse invitation) {
        List<String> roles = user == null ? List.of() : roleCodes(user);
        AccountInfo account = user == null || setupState == null ? null : new AccountInfo(user.getId(),
                user.getEmail(), user.getStatus(), user.getLockedUntil(), user.isMustChangePassword(), setupState,
                user.getPasswordState() == PasswordState.TEMPORARY ? user.getTemporaryPasswordExpiresAt() : null,
                user.getLastLoginAt(), mfaEnabled, invitation);
        return new EmployeeResponse(employee.getId(), employee.getEmployeeNumber(), employee.getFirstName(),
                employee.getLastName(), employee.displayName(), employee.getEmail(), employee.getPhone(),
                employee.getJobTitle(), employee.getTimeZone(), employee.getHolidayRegion(), schedule, team,
                supervisedTeams, roles, employee.isActive(), account, employee.getHiredOn(), employee.getLeftOn(),
                employee.getCreatedAt(), employee.getUpdatedAt(), employee.getVersion());
    }

    static List<String> roleCodes(User user) {
        return user.getRoles().stream().map(Role::getCode).sorted().toList();
    }

    static NotificationPreferences preferences(UserPreferences preferences) {
        return new NotificationPreferences(preferences.isLeaveUpdates(), preferences.isCorrectionUpdates(),
                preferences.isClockOutReminders(), preferences.isCompanyNews(), preferences.isSyncProblems(),
                preferences.isWorkReminders(), new QuietHours(preferences.isQuietHoursEnabled(), preferences.getQuietHoursStart().format(HH_MM),
                        preferences.getQuietHoursEnd().format(HH_MM)));
    }

    static RoleResponse role(Role role) {
        List<String> permissions = role.getPermissions().stream().map(Permission::getCode).sorted().toList();
        return new RoleResponse(role.getId(), role.getCode(), role.getName(), role.getDescription(), role.isSystem(),
                permissions, role.getVersion());
    }

    static PermissionResponse permission(Permission permission) {
        return new PermissionResponse(permission.getCode(), permission.getDescription());
    }

    static Comparator<Employee> byName() {
        return Comparator.comparing(Employee::getLastName).thenComparing(Employee::getFirstName);
    }
}
