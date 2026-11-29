package com.fiberglassaa.attendance.api;

public enum SyncResultStatus {
    /** Stored and applied. */
    ACCEPTED,
    /** Already received earlier; the original result is returned. */
    DUPLICATE,
    /** Stored but not applied (see code); shown to the employee. */
    REJECTED,
    /** Stored; a supervisor must resolve it (e.g. conflicting sessions from two devices). */
    NEEDS_REVIEW
}
