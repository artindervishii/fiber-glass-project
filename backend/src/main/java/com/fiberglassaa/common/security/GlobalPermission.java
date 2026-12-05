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
    AUDIT_READ("audit.read"),
    // Phase 4: compliance and site reports
    /** Qualification types and employees' qualification records (create, edit, delete, export). */
    QUALIFICATIONS_MANAGE("qualifications.manage"),
    /** Write, publish, remind, archive and export safety briefings. */
    BRIEFINGS_MANAGE("briefings.manage"),
    /** Write daily site reports in the app, for job sites the employee is assigned to. */
    SITEREPORTS_WRITE("sitereports.write"),
    /** Read daily site reports in the dashboard. */
    SITEREPORTS_READ("sitereports.read"),
    /** Reopen a submitted daily site report. */
    SITEREPORTS_MANAGE("sitereports.manage");

    private final String code;

    GlobalPermission(String code) {
        this.code = code;
    }

    public String code() {
        return code;
    }
}
