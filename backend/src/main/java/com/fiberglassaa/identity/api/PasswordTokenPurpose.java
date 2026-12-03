package com.fiberglassaa.identity.api;

/** What an emailed set-password link is for. */
public enum PasswordTokenPurpose {
    /** "Forgot password": replaces the current password. */
    PASSWORD_RESET,
    /** Employee invitation: the first password of a new account. */
    INVITATION
}
