package com.fiberglassaa.dashboard.api;

/** Where a session on the map stands. */
public enum AttendanceMapState {
    WORKING,
    ON_BREAK,
    /** Clocked out. */
    ENDED,
    /** Left open past its day (or ended by the midnight system stop). */
    MISSING_CLOCK_OUT
}
