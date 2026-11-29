package com.fiberglassaa.common.security;

/** Permissions that are not tied to another employee's records. */
public enum GlobalPermission {
    // Self-service actions on the caller's own records
    ATTENDANCE_RECORD("attendance.record"),
    CORRECTIONS_REQUEST("corrections.request"),
    LEAVE_REQUEST("leave.request"),
    DOCUMENTS_UPLOAD("documents.upload"),
    // Administration
    EMPLOYEES_MANAGE("employees.manage"),
    ROLES_MANAGE("roles.manage"),
    TEAMS_MANAGE("teams.manage"),
    PROJECTS_MANAGE("projects.manage"),
    SCHEDULES_MANAGE("schedules.manage"),
    SETTINGS_MANAGE("settings.manage"),
    ANNOUNCEMENTS_PUBLISH("announcements.publish"),
    AUDIT_READ("audit.read");

    private final String code;

    GlobalPermission(String code) {
        this.code = code;
    }

    public String code() {
        return code;
    }
}
