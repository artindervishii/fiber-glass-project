package com.fiberglassaa.identity;

/** The notification categories an employee can switch on or off (Profile · Notification preferences). */
public enum NotificationCategory {
    LEAVE_UPDATES,
    CORRECTION_UPDATES,
    /** Timer reminders: they still come through during quiet hours. */
    CLOCK_OUT_REMINDERS,
    COMPANY_NEWS,
    SYNC_PROBLEMS,
    /** Clock-in and clock-out reminders at the start and end times of the worker's schedule. */
    WORK_REMINDERS
}
