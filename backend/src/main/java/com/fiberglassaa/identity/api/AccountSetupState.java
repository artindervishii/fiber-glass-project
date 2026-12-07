package com.fiberglassaa.identity.api;

/** How far a login account is set up: whether its holder can sign in, and what an administrator can do next. */
public enum AccountSetupState {
    /** The person chose their own password. */
    ACTIVE,
    /** Waiting for activation: the newest activation link is open. */
    INVITATION_PENDING,
    /** Waiting for activation, but the newest link expired or was revoked: send a new one. */
    INVITATION_EXPIRED,
    /** A temporary password from an administrator is waiting to be changed at the first sign-in. */
    TEMPORARY_PASSWORD,
    /** The temporary password ran out before it was changed: issue a new one or send an activation link. */
    TEMPORARY_PASSWORD_EXPIRED
}
