package com.fiberglassaa.notifications.api;

/** Where an announcement stands for one recipient, from least to most. */
public enum AnnouncementRecipientStatus {
    /** The employee's app has not reached the server since the announcement was published. */
    WAITING,
    /** The app has been in contact since it was published, but the notification is not read. */
    DELIVERED,
    /** The recipient opened the notification or marked it as read. */
    READ,
    /** The recipient confirmed that they have read it (only when confirmation was requested). */
    CONFIRMED
}
