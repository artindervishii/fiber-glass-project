package com.fiberglassaa.notifications.api;

/** The dashboard page an alert opens. */
public enum AlertTargetType {
    LEAVE_REQUEST,
    TIME_CORRECTION,
    /** The attendance review queue entry of one event. */
    ATTENDANCE_EVENT,
    /** One employee's day (hours). */
    EMPLOYEE_DAY,
    /** One employee's week review. */
    EMPLOYEE_WEEK,
    /** One of the reader's report exports (export history). */
    REPORT_EXPORT,
    /** One qualification record (target ID); the employee is the alert's employee. */
    QUALIFICATION,
    /** One safety briefing. */
    BRIEFING,
    /** One daily site report. */
    SITE_REPORT
}
