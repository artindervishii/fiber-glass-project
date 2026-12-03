package com.fiberglassaa.attendance.api;

/** Current server verdict on a synced event, after any supervisor decision. */
public enum EventVerdictStatus {
    /** Counts (an undone start counts as accepted: it did what the employee asked). */
    ACCEPTED,
    /** Does not count (see code). */
    REJECTED,
    /** Counts until a supervisor decides. */
    NEEDS_REVIEW
}
