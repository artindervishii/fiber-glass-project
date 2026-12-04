package com.fiberglassaa.identity.api;

/** Filter for the employee list by the account's newest invitation: its {@link InvitationStatus}, or none. */
public enum InvitationFilter {
    PENDING,
    ACCEPTED,
    EXPIRED,
    REVOKED,
    /** Never invited: no login account, or an account that got a one-time password instead. */
    NONE
}
