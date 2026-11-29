package com.fiberglassaa.attendance.api;

/** Server-side status of a stored attendance event. */
public enum AttendanceEventStatus {
    ACCEPTED,
    REJECTED,
    NEEDS_REVIEW,
    /** Cancelled by a VOID event. */
    VOIDED
}
