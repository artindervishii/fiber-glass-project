package com.fiberglassaa.common.security;

/**
 * Permissions that apply to a specific employee's records. The stored codes carry a scope suffix,
 * e.g. {@code leave.read.team}. Review permissions never apply to the caller's own records.
 */
public enum ScopedPermission {
    EMPLOYEES_READ("employees.read", true),
    ATTENDANCE_READ("attendance.read", true),
    ATTENDANCE_RESOLVE("attendance.resolve", false),
    TIMESHEETS_READ("timesheets.read", true),
    /** Approving a week of hours or asking about it (weekly hours review). */
    TIMESHEETS_APPROVE("timesheets.approve", false),
    CORRECTIONS_READ("corrections.read", true),
    CORRECTIONS_APPROVE("corrections.approve", false),
    LEAVE_READ("leave.read", true),
    LEAVE_APPROVE("leave.approve", false),
    LEAVE_BALANCES_MANAGE("leave.balances.manage", false),
    /** Owners always see their own documents; this grants access to other employees' medical documents. */
    DOCUMENTS_MEDICAL_READ("documents.medical.read", false),
    /** Employees' qualifications and certificates (self in the app; team and all in the dashboard). */
    QUALIFICATIONS_READ("qualifications.read", true),
    /** Who confirmed which safety briefing (team and all). */
    BRIEFINGS_READ("briefings.read", true);

    private final String base;
    private final boolean appliesToSelf;

    ScopedPermission(String base, boolean appliesToSelf) {
        this.base = base;
        this.appliesToSelf = appliesToSelf;
    }

    public String code(Scope scope) {
        return base + "." + scope.suffix();
    }

    /** False for review permissions: nobody approves their own requests. */
    public boolean appliesToSelf() {
        return appliesToSelf;
    }
}
