package com.fiberglassaa.attendance.api;

public enum AttendanceEventType {
    WORK_START,
    BREAK_START,
    BREAK_END,
    WORK_STOP,
    /** Undo of a WORK_START within the 3-second window; set voidsClientEventId. */
    VOID
}
