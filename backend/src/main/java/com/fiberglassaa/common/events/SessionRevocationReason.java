package com.fiberglassaa.common.events;

/** Why all sessions (refresh tokens) of a user end. */
public enum SessionRevocationReason {
    PASSWORD_RESET,
    ACCOUNT_DISABLED
}
