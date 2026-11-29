package com.fiberglassaa.attendance.api;

/** Live hints for the Home screen, computed from today's work and the company policy. */
public enum AttendanceFlag {
    /** Worked past a break threshold without enough break. */
    BREAK_DUE,
    /** Worked past the daily target. */
    OVERTIME,
    /** Close to the daily limit (warning, default 9:30). */
    NEAR_LIMIT,
    /** Daily limit reached: ask "Still working?" (default 10:00). */
    LIMIT_CHECK
}
