package com.fiberglassaa.notifications.api;

public enum AnnouncementAudience {
    /** Every active employee (ANNOUNCEMENT). */
    ALL,
    /** Members of the given teams (TEAM_UPDATE). */
    TEAMS,
    /** Employees chosen one by one (ANNOUNCEMENT). */
    EMPLOYEES
}
