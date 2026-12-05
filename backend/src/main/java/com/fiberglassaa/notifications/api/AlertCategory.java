package com.fiberglassaa.notifications.api;

/** Groups of alerts for the notification center's filters. */
public enum AlertCategory {
    /** Leave requests and time corrections waiting for a decision. */
    REQUESTS,
    /** Attendance that needs a look: review events, missed clock-outs, weekly reviews. */
    ATTENDANCE,
    /** Technical problems such as rejected syncs ("System alerts"). */
    SYSTEM,
    /** Qualifications and safety briefings that need attention, and site reports with obstructions or incidents. */
    COMPLIANCE
}
