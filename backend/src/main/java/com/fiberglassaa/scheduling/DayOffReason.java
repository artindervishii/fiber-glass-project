package com.fiberglassaa.scheduling;

/** Why a day in a range is not a working day. */
public enum DayOffReason {
    /** The work schedule has no target on this weekday (weekend for a Mon–Fri schedule). */
    WEEKEND,
    HOLIDAY
}
