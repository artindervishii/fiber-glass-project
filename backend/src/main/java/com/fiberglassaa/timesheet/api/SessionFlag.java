package com.fiberglassaa.timesheet.api;

public enum SessionFlag {
    /** Changed by an approved correction. */
    CORRECTED,
    /** Ends on a later calendar day; counts toward the day it started. */
    CROSSES_MIDNIGHT,
    /** Statutory break not reached. */
    BREAK_TOO_SHORT,
    OVER_DAILY_LIMIT,
    NEEDS_REVIEW,
    MISSING_CLOCK_OUT
}
