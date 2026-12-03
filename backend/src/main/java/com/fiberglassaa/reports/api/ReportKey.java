package com.fiberglassaa.reports.api;

/** The reports of the catalog. */
public enum ReportKey {
    /** Hours per employee for a period: the rows of GET /timesheets/summary. */
    TIMESHEET_SUMMARY,
    /** "Employee attendance": one row per work session with minutes, flags and (where permitted) locations. */
    ATTENDANCE_SESSIONS,
    /** Leave requests with dates, days and decisions. */
    LEAVE_REQUESTS,
    /** Annual leave balances per employee for a year. */
    LEAVE_BALANCES,
    /** "Working hours": recorded hours per employee and day, with the ISO week. */
    WORKING_HOURS,
    /** Hours above the target per employee and ISO week, under the company's overtime rule. */
    OVERTIME,
    /** Recorded breaks per worked day compared with the statutory break of the attendance policy. */
    BREAK_DURATIONS,
    /** One timesheet per employee: every day of the period, filtered by the weekly hours review. */
    MONTHLY_TIMESHEETS,
    /** Leave and sick days per employee and day, plus past workdays without any record. */
    ABSENCES,
    /** Recorded and contracted hours per team. */
    TEAM_HOURS,
    /** Recorded hours per project, job site and employee. */
    PROJECT_HOURS,
    /** Per employee: hours, overtime and absence days of the weeks the review lets through, for payroll. */
    PAYROLL_PREPARATION
}
