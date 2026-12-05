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
    WEEK_CLARIFICATION_REQUESTED,
    /** A qualification of the employee expires soon: params {@code qualificationId}, {@code typeName}, {@code expiresOn}. */
    QUALIFICATION_EXPIRING,
    /** A qualification of the employee has expired: params {@code qualificationId}, {@code typeName}, {@code expiresOn}. */
    QUALIFICATION_EXPIRED,
    /** A safety briefing to confirm: params {@code briefingId}, {@code title}, {@code dueOn}. */
    BRIEFING_ASSIGNED,
    /** A reminder to confirm a safety briefing: params {@code briefingId}, {@code title}, {@code dueOn}. */
    BRIEFING_REMINDER
}
