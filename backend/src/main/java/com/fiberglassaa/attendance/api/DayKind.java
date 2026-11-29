package com.fiberglassaa.attendance.api;

/** How a day appears in the Home week strip and the month calendar. */
public enum DayKind {
    /** Past day with recorded work. */
    RECORDED,
    TODAY,
    /** Approved leave. */
    LEAVE,
    /** Past workday with a problem: missing clock-out, nothing recorded or pending review. */
    OPEN,
    /** Weekend, public holiday or day without target ("Day off"). */
    OFF,
    FUTURE
}
