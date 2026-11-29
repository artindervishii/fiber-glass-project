package com.fiberglassaa.timesheet.api;

public enum DayStatus {
    MISSING_CLOCK_OUT,
    CORRECTION_PENDING,
    NEEDS_REVIEW,
    /** Workday in the past with less recorded than expected or nothing at all. */
    INCOMPLETE
}
