package com.fiberglassaa.notifications.api;

/** Where an announcement stands. Only SENT ones have recipients; the others can still be edited. */
public enum AnnouncementStatus {
    /** Saved, not sent. */
    DRAFT,
    /** Goes out at scheduledFor unless edited, cancelled (back to DRAFT) or deleted before. */
    SCHEDULED,
    /** Sent: the recipients are fixed. */
    SENT
}
