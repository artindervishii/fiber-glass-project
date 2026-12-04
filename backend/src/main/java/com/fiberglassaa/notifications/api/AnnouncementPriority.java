package com.fiberglassaa.notifications.api;

/** How an announcement reaches the phone. */
public enum AnnouncementPriority {
    /** Listed under Notifications in the app, without a push. */
    NORMAL,
    /** A push, and pinned at the top of the app's list for a while (24 hours by default). */
    IMPORTANT,
    /** A push with sound; the app can show unread ones on its Home screen. */
    URGENT
}
