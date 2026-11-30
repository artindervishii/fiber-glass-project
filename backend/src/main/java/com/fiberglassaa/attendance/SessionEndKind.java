package com.fiberglassaa.attendance;

/** How a working session ended. */
public enum SessionEndKind {
    /** Still running. */
    OPEN,
    /** Stopped by the employee, by an approved correction or by a stop a supervisor accepted. */
    STOPPED,
    /** Ended by the server at midnight without a clock-out: a missing clock-out that counts no hours until fixed. */
    AUTO_STOPPED
}
