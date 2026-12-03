package com.fiberglassaa.identity.api;

public enum InvitationStatus {
    /** Sent, link not used yet and still valid. */
    PENDING,
    /** The employee chose a password with the link. */
    ACCEPTED,
    /** The link ran out before it was used. */
    EXPIRED,
    /** An admin revoked the invitation. */
    REVOKED
}
