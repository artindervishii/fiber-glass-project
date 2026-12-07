package com.fiberglassaa.identity.api;

/** What became of the email with a link. */
public enum DeliveryStatus {
    /** Waiting to be sent (or retrying because the mail server could not be reached). */
    PENDING,
    /** The mail server accepted it. */
    SENT,
    /** Sending failed after every try, or it was still unsent long after (e.g. lost in a restart). */
    FAILED,
    /** Mail is not configured on the server: the link exists but no email left. */
    NOT_SENT,
    /** No email: an administrator copied the link to hand it over. */
    MANUAL
}
