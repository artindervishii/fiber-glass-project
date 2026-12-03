package com.fiberglassaa.notifications.api;

public enum NotificationType {
    LEAVE_APPROVED,
    LEAVE_REJECTED,
    CORRECTION_APPROVED,
    CORRECTION_REJECTED,
    MISSED_CLOCK_OUT,
    ANNOUNCEMENT,
    TEAM_UPDATE,
    SYNC_PROBLEM,
    /**
     * A supervisor asked about the employee's week: {@code title} is a localized heading, {@code body} the question;
     * params {@code weekStart}, {@code weekEnd} and {@code reviewerName} when known.
     */
    WEEK_CLARIFICATION_REQUESTED
}
