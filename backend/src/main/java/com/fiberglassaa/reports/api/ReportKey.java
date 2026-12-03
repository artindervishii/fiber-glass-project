package com.fiberglassaa.reports.api;

/** The reports of the catalog. */
public enum ReportKey {
    /** Hours per employee for a period: the rows of GET /timesheets/summary. */
    TIMESHEET_SUMMARY,
    /** One row per work session with minutes, flags and (where permitted) start/stop locations. */
    ATTENDANCE_SESSIONS,
    /** Leave requests with dates, days and decisions. */
    LEAVE_REQUESTS,
    /** Annual leave balances per employee for a year. */
    LEAVE_BALANCES
}
